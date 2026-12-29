// bartleby retire: marks a project as retired. It adds a notice to README.md,
// below the tagline, and to site/index.md, below the title, where the page
// shows it under the tagline. It adds a Retired section to CHANGELOG.md, and
// saves what the notice says in bartleby.toml. Bartleby prints the commands
// that publish the page and archive the repository, and never runs them.
import path from "node:path";
import {
	addRetired,
	CHANGELOG_FILE,
	type Changelog,
	latestRelease,
	listsUnreleased,
	readChangelog,
} from "../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { likelyName } from "../details.js";
import { exists, PAGE_FILE, README_FILE, readIfExists } from "../files.js";
import { type GitState, readGit } from "../git.js";
import { releaseLink } from "../github.js";
import { FAREWELL_DIRECTORY } from "../gitignore.js";
import {
	addressFlag,
	checkMissing,
	lineFlag,
	localDate,
	type Needs,
	optionalAddressProblem,
	parseDate,
	projectOffers,
	repositoryFlag,
	repositoryValue,
	savedAddress,
	textValue,
} from "../inputs.js";
import {
	answerProblems,
	errors,
	questions,
	report,
	warnings,
} from "../messages.js";
import { packageVersion } from "../paths.js";
import { editedFiles, Plan, runPlan } from "../plan.js";
import { projectRegistries, savedRegistries } from "../registries.js";
import { formatVersion, parseVersion, releaseBranch } from "../semver.js";
import { shellQuote } from "../shell.js";
import { headings } from "../site.js";
import { planSteps, printSteps, type Step } from "../steps.js";
import { render, renderHtml } from "../templates.js";
import { readPackageJson, readPyproject } from "../versions.js";
import { PAGES_WORKFLOW } from "../workflows.js";
import { readWorkflow } from "./existing.js";
import { warnReadmeMismatch } from "./readme-mismatch.js";

export interface RetireOptions {
	dryRun?: boolean;
	name?: string;
	date?: string;
	finalRelease?: string;
	repository?: string;
	alternative?: string;
	alternativeUrl?: string;
}

/** A project to recommend instead, with its address if there is one. */
interface Alternative {
	name: string;
	url: string | null;
}

/** The flags' values, checked before anything is asked. */
interface Flags {
	date: string;
	/** null for --final-release none. */
	finalRelease?: string | null;
	repository?: string;
	alternative?: Alternative;
}

/** A release such as 0.4.1, from --final-release. "none" means there's no release. */
function finalReleaseFlag(value: string): string | null {
	const text = lineFlag("--final-release", value);
	if (text.toLowerCase() === "none") return null;
	const version = parseVersion(text);
	if (version?.stage !== "release") throw errors.invalidFinalRelease(text);
	return formatVersion(version);
}

function checkFlags(options: RetireOptions, ctx: Context): Flags {
	if (options.alternativeUrl !== undefined && options.alternative === undefined)
		throw errors.alternativeUrlAlone();
	const flags: Flags = { date: localDate(ctx.now) };
	if (options.date !== undefined) flags.date = parseDate(options.date);
	if (options.finalRelease !== undefined)
		flags.finalRelease = finalReleaseFlag(options.finalRelease);
	if (options.repository !== undefined)
		flags.repository = repositoryFlag(options.repository);
	if (options.alternative !== undefined) {
		let url: string | null = null;
		if (options.alternativeUrl !== undefined)
			url = addressFlag(
				"--alternative-url",
				options.alternativeUrl,
				errors.invalidAlternativeUrl,
			);
		flags.alternative = {
			name: lineFlag("--alternative", options.alternative),
			url,
		};
	}
	return flags;
}

/** The final release, asked for when there's no changelog to read it from. Empty means none. */
async function askFinalRelease(ctx: Context): Promise<string | null> {
	const answer = await ctx.prompter.text({
		message: questions.finalRelease,
		flag: "--final-release",
		placeholder: questions.finalReleaseHint,
		validate: (value) => {
			if (value.trim() === "") return undefined;
			const version = parseVersion(value);
			if (version?.stage === "release") return undefined;
			return answerProblems.notFinalRelease;
		},
	});
	const version = parseVersion(answer);
	if (!version) return null;
	return formatVersion(version);
}

/**
 * A project to recommend instead: from --alternative and --alternative-url,
 * then bartleby.toml, or else, in a terminal, from two questions that can be
 * left empty.
 */
async function alternativeValue(
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<Alternative | null> {
	if (flags.alternative) return flags.alternative;
	const saved = textSetting(config, "alternative");
	if (saved !== undefined) {
		const url = savedAddress(config, "alternative_url") ?? null;
		return { name: saved, url };
	}
	if (!ctx.prompter.interactive) return null;
	const name = await ctx.prompter.text({
		message: questions.alternative,
		flag: "--alternative",
		placeholder: questions.alternativeHint,
		validate: (value) =>
			/[\r\n]/.test(value) ? answerProblems.multiline : undefined,
	});
	if (name.trim() === "") return null;
	const url = await ctx.prompter.text({
		message: questions.alternativeUrl,
		flag: "--alternative-url",
		placeholder: questions.alternativeUrlHint,
		validate: optionalAddressProblem,
	});
	return { name: name.trim(), url: url.trim() || null };
}

/** Asks whether to retire a project that has changes it never released. */
async function retireAnyway(ctx: Context): Promise<boolean> {
	const { no, yes } = questions.unreleasedChoices;
	const answer = await ctx.prompter.choose({
		message: questions.unreleased(CHANGELOG_FILE),
		options: [
			{ value: "no", label: no },
			{ value: "yes", label: yes },
		],
		initialValue: "no",
	});
	return answer === "yes";
}

/** The package's name on npm and on PyPI, from package.json and pyproject.toml. */
async function packageNames(
	root: string,
): Promise<{ npm?: string; pypi?: string }> {
	const npm = (await readPackageJson(root))?.data.name;
	const project = (await readPyproject(root))?.data.project as
		| { name?: unknown }
		| undefined;
	return {
		npm: typeof npm === "string" ? npm : undefined,
		pypi: typeof project?.name === "string" ? project.name : undefined,
	};
}

/** Where the project is published, and under which names. */
async function publishedAs(root: string, config: ProjectConfig) {
	const registries = await projectRegistries(config, root);
	const names = await packageNames(root);
	return {
		registries,
		npm: registries.includes("npm") ? names.npm : undefined,
		pypi: registries.includes("pypi") ? names.pypi : undefined,
	};
}

/**
 * The page for the final release: its GitHub release when the repository is on
 * GitHub and git has the tag, or else its page on npm or PyPI. Null when
 * there's none of these.
 */
async function releaseAddress(
	release: string,
	repository: string,
	git: GitState | undefined,
	published: { npm?: string; pypi?: string },
): Promise<string | null> {
	const link = releaseLink(repository, release);
	if (link && git && (await git.hasTag(`v${release}`))) return link;
	if (published.npm)
		return `https://www.npmjs.com/package/${published.npm}/v/${release}`;
	if (published.pypi)
		return `https://pypi.org/project/${published.pypi}/${release}/`;
	return null;
}

/** A date such as 2026-12-23 written out, as in December 23, 2026. */
function longDate(date: string): string {
	const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
	// UTC on both sides, so the day never shifts in a time zone behind UTC.
	const format = new Intl.DateTimeFormat("en-US", {
		dateStyle: "long",
		timeZone: "UTC",
	});
	return format.format(new Date(Date.UTC(year, month - 1, day)));
}

/**
 * `text` with `notice` below its # title, or below the paragraph after the
 * title when that paragraph is `tagline`. With no title, or one in HTML, the
 * notice goes at the top.
 */
function addNotice(text: string, notice: string, tagline?: string): string {
	const newline = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	const noticeLines = notice.trimEnd().split(/\r?\n/);
	const title = headings(text, "h1")[0];
	const above = lines.slice(0, title?.start).join("\n");
	if (!title || /<h1[\s>]/i.test(above))
		return [...noticeLines, "", ...lines].join(newline);

	let at = title.end;
	let start = at;
	while (start < lines.length && lines[start]?.trim() === "") start++;
	let end = start;
	while (end < lines.length && lines[end]?.trim() !== "") end++;
	const paragraph = lines.slice(start, end).join(" ").trim();
	if (tagline !== undefined && paragraph === tagline.trim()) at = end;

	const before = lines.slice(0, at);
	const after = lines.slice(at);
	while (after.length > 0 && after[0]?.trim() === "") after.shift();
	return [...before, "", ...noticeLines, "", ...after].join(newline);
}

/**
 * Fails if the project is retired already, if it isn't on main, or if its
 * Pages workflow runs a Bartleby whose bartleby.css has no styles for the
 * notice. Returns the project's git state.
 */
async function checkCanRetire(
	root: string,
	config: ProjectConfig,
): Promise<GitState | undefined> {
	const retired = textSetting(config, "retired_on");
	if (retired !== undefined) throw errors.alreadyRetired(CONFIG_FILE, retired);

	const git = await readGit(root);
	if (git && git.branch !== "main") throw errors.retireOffMain(git.branch);

	const workflow = await readWorkflow(root, "retire");
	if (workflow?.isOlder)
		throw errors.oldRangeToRetire(
			PAGES_WORKFLOW,
			workflow.runs,
			packageVersion(),
		);
	return git;
}

/** The files that say a project is retired. A project has at least one. */
interface NoticeFiles {
	readme: string | undefined;
	page: string | undefined;
	changelog: Changelog | undefined;
}

async function readNoticeFiles(root: string): Promise<NoticeFiles> {
	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	const changelog = await readChangelog(root);
	if (readme === undefined && page === undefined && !changelog)
		throw errors.nothingToRetire();
	return { readme, page, changelog };
}

/** What the notice says about the project, from flags, its files, or questions. */
interface Answers {
	name: string;
	repository: string;
	/** null for a project with no release. */
	release: string | null;
	alternative: Alternative | null;
}

async function retireAnswers(
	options: RetireOptions,
	flags: Flags,
	config: ProjectConfig,
	changelog: Changelog | undefined,
	ctx: Context,
): Promise<Answers> {
	const root = ctx.cwd;
	const needs: Needs = {
		"--name": options.name ?? textSetting(config, "name"),
		"--repository": flags.repository ?? textSetting(config, "repository"),
	};
	// The changelog says which release was the last.
	if (!changelog) needs["--final-release"] = flags.finalRelease;
	await checkMissing(needs, ctx, projectOffers(options, config, root));
	const name = await textValue(
		"name",
		options.name,
		textSetting(config, "name"),
		{ message: questions.name, initialValue: likelyName(root)?.value },
		ctx,
	);
	const repository = await repositoryValue(flags.repository, config, root, ctx);
	let release = flags.finalRelease;
	if (release === undefined && changelog)
		release = latestRelease(changelog) ?? null;
	if (release === undefined) release = await askFinalRelease(ctx);
	const alternative = await alternativeValue(flags, config, ctx);
	return { name, repository, release, alternative };
}

/** Plans the notice in the README and the project page, and the Retired section in the changelog. */
async function planNotices(
	plan: Plan,
	config: ProjectConfig,
	{ readme, page, changelog }: NoticeFiles,
	values: Record<string, unknown>,
): Promise<void> {
	const root = plan.cwd;
	if (readme !== undefined) {
		const notice = await render("retire/notice.md.njk", values);
		const tagline = textSetting(config, "tagline");
		plan.edit(
			path.join(root, README_FILE),
			addNotice(readme, notice, tagline),
			report.addsNotice,
		);
	}
	if (page !== undefined) {
		const notice = await renderHtml("retire/notice.html.njk", values);
		plan.edit(
			path.join(root, PAGE_FILE),
			addNotice(page, notice),
			report.addsNotice,
		);
	}
	if (changelog) {
		const section = await render("retire/changelog.md.njk", values);
		plan.edit(
			path.join(root, CHANGELOG_FILE),
			addRetired(changelog, section),
			report.addsRetired,
		);
	}
}

/** What the steps after retiring a project depend on. */
type Retired = Parameters<typeof report.retireNext>[0];

/**
 * How to publish the page with the notice: from the final release's branch if
 * there is one, or else from main. `commit` is the command that commits the
 * notice. Undefined for a page that Bartleby can't have published.
 */
async function pageToPublish(
	root: string,
	config: ProjectConfig,
	git: GitState | undefined,
	release: string | null,
	commit: string,
): Promise<Retired["page"]> {
	// The workflow may run the project's own script, which readWorkflow leaves out.
	const usesPages = await exists(path.join(root, PAGES_WORKFLOW));
	// With no address saved, Bartleby can't have built the site for another host.
	const hasAddress = textSetting(config, "site_url") !== undefined;
	if (!usesPages && !hasAddress) return undefined;

	const workflowFile = path.basename(PAGES_WORKFLOW);
	const run = (ref: string) =>
		usesPages ? `gh workflow run ${workflowFile} --ref ${ref}` : undefined;
	const version = release ? parseVersion(release) : undefined;
	const branch = version && releaseBranch(version);
	if (!git || !branch || !release || !(await git.hasBranch(branch)))
		return { run: run("main") };
	// The page needs only the notice. bartleby.toml can hold the version,
	// which differs on main, so the branch keeps its own.
	return {
		run: run(branch),
		from: {
			branch,
			release,
			settings: CONFIG_FILE,
			commands: [
				`git switch ${branch}`,
				"git cherry-pick --no-commit main",
				`git restore --source=HEAD --staged --worktree ${CONFIG_FILE}`,
				commit,
				"git push",
			],
		},
	};
}

/** The steps that commit the notice, publish the page, and archive the project. */
async function stepsToRetire(
	plan: Plan,
	config: ProjectConfig,
	git: GitState | undefined,
	hasPage: boolean,
	{ name, release }: Answers,
	published: { npm?: string; pypi?: string },
): Promise<Step[]> {
	const changed = (await editedFiles(plan)).map(shellQuote);
	const commit = `git commit -m ${shellQuote(`docs: retire ${name}`)}`;
	const next: Retired = {
		commit: [`git add ${changed.join(" ")}`, commit, "git push"],
		archive: "gh repo archive",
		drafts: [
			"bartleby draft post farewell",
			"bartleby draft microblog farewell",
			"bartleby draft newsletter farewell",
		],
	};
	if (hasPage)
		next.page = await pageToPublish(plan.cwd, config, git, release, commit);
	// Only a release was ever published.
	if (release && published.npm) {
		const message = report.npmDeprecation(name, release);
		next.npm = `npm deprecate ${shellQuote(published.npm)} ${shellQuote(message)}`;
	}
	if (release && published.pypi)
		next.pypi = `https://pypi.org/manage/project/${published.pypi}/settings/`;
	return report.retireNext(next);
}

/**
 * Adds the retirement notice to README.md and site/index.md, adds a Retired
 * section to CHANGELOG.md, and saves the date, the final release, and the
 * alternative in bartleby.toml. Then prints the steps that publish the page,
 * on GitHub Pages or another host, and archive the repository, and saves them
 * beside the farewell drafts.
 */
export async function retire(options: RetireOptions, ctx: Context) {
	const root = ctx.cwd;
	const flags = checkFlags(options, ctx);
	const config = await readProjectConfig(root);
	const git = await checkCanRetire(root, config);
	const files = await readNoticeFiles(root);
	const { readme, page, changelog } = files;
	const keepsUnreleased = changelog !== undefined && listsUnreleased(changelog);
	if (keepsUnreleased && ctx.prompter.interactive) {
		if (!(await retireAnyway(ctx))) {
			ctx.stdout.write(`${report.releaseFirst}\n`);
			return;
		}
	}

	const answers = await retireAnswers(options, flags, config, changelog, ctx);
	const { name, repository, release, alternative } = answers;
	const published = await publishedAs(root, config);
	const values = {
		...answers,
		date: flags.date,
		longDate: longDate(flags.date),
		releaseLink:
			release && (await releaseAddress(release, repository, git, published)),
	};

	const plan = new Plan(root);
	await planNotices(plan, config, files, values);
	const settings = updateConfig(config, {
		name,
		repository,
		registries: savedRegistries(config) ? undefined : published.registries,
		retired_on: flags.date,
		final_release: release ?? undefined,
		alternative: alternative?.name,
		alternative_url: alternative?.url ?? undefined,
	});
	plan.update(
		path.join(root, CONFIG_FILE),
		settings.contents,
		settings.changed,
	);

	const hasPage = page !== undefined;
	const steps = await stepsToRetire(
		plan,
		config,
		git,
		hasPage,
		answers,
		published,
	);
	const saved = await planSteps(plan, FAREWELL_DIRECTORY, {
		title: `Next steps to retire ${name}`,
		command: "bartleby retire",
		steps,
	});

	const outcomes = await runPlan(
		plan,
		{ dryRun: options.dryRun, startAgain: "undo" },
		ctx,
	);
	// The notice has the new name, so look at the README from before it.
	await warnReadmeMismatch(config, { name }, outcomes, options, ctx, readme);
	if (keepsUnreleased && !ctx.prompter.interactive)
		ctx.stderr.write(
			`${warnings.unreleasedKept(CHANGELOG_FILE, !options.dryRun)}\n`,
		);
	if (options.dryRun) return;
	printSteps([...steps, report.stepsSaved(saved)], ctx);
}
