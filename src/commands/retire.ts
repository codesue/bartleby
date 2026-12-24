// bartleby retire: marks a project as retired. It adds a notice to README.md,
// below the tagline, and to site/index.md, below the title, where the page
// shows it under the tagline. It adds a Retired section to CHANGELOG.md, and
// saves what the notice says in bartleby.toml. Bartleby prints the commands that publish
// the page and archive the repository, and never runs them.
import path from "node:path";
import {
	addRetired,
	CHANGELOG_FILE,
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
import { readIfExists } from "../files.js";
import { type GitState, readGit } from "../git.js";
import {
	isWebsite,
	lineFlag,
	localDate,
	repositoryFlag,
	repositoryValue,
	textValue,
	websiteProblem,
} from "../inputs.js";
import { errors, problems, questions, report, warnings } from "../messages.js";
import { packageVersion } from "../paths.js";
import { Plan, runPlan } from "../plan.js";
import { detectRegistries, savedRegistries } from "../registries.js";
import { formatVersion, parseVersion } from "../semver.js";
import { shellQuote } from "../shell.js";
import { render, renderHtml } from "../templates.js";
import { readPackageJson, readPyproject } from "../versions.js";
import { PAGES_WORKFLOW } from "./add/site.js";
import { PAGE_FILE } from "./build/site.js";
import { parseDate, releaseLink } from "./draft/inputs.js";
import { readWorkflow } from "./existing.js";

const README_FILE = "README.md";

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

/** A web address from a flag, such as --alternative-url. */
function addressFlag(flag: string, value: string): string {
	const problem = websiteProblem(value);
	if (problem === "notWebsite")
		throw errors.invalidAlternativeUrl(flag, value.trim());
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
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
			url = addressFlag("--alternative-url", options.alternativeUrl);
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
			return problems.notFinalRelease;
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
		const url = textSetting(config, "alternative_url") ?? null;
		if (url !== null && !isWebsite(url))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"alternative_url",
				url,
				"a full web address that starts with https:// or http://",
			);
		return { name: saved, url };
	}
	if (!ctx.prompter.interactive) return null;
	const name = await ctx.prompter.text({
		message: questions.alternative,
		flag: "--alternative",
		placeholder: questions.alternativeHint,
		validate: (value) =>
			/[\r\n]/.test(value) ? problems.multiline : undefined,
	});
	if (name.trim() === "") return null;
	const url = await ctx.prompter.text({
		message: questions.alternativeUrl,
		flag: "--alternative-url",
		placeholder: questions.alternativeUrlHint,
		validate: (value) => {
			if (value.trim() === "") return undefined;
			const problem = websiteProblem(value);
			return problem && problems[problem];
		},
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
	const registries = savedRegistries(config) ?? (await detectRegistries(root));
	const names = await packageNames(root);
	return {
		registries,
		npm: registries.includes("npm") ? names.npm : undefined,
		pypi: registries.includes("pypi") ? names.pypi : undefined,
	};
}

/**
 * The page for the final release: its GitHub release when git has its tag,
 * or else its page on npm or PyPI. Null when there's neither.
 */
async function releaseAddress(
	release: string,
	repository: string,
	git: GitState | undefined,
	published: { npm?: string; pypi?: string },
): Promise<string | null> {
	if (git && (await git.hasTag(`v${release}`)))
		return releaseLink(repository, release);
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
 * title when that paragraph is `tagline`. With no title, the notice goes at
 * the top.
 */
export function addNotice(
	text: string,
	notice: string,
	tagline?: string,
): string {
	const newline = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	const noticeLines = notice.trimEnd().split(/\r?\n/);
	const title = lines.findIndex((line) => /^#\s/.test(line));
	if (title === -1) return [...noticeLines, "", ...lines].join(newline);

	let at = title + 1;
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

/** The release branch for a version, such as release/0.4 for 0.4.1. */
function releaseBranch(release: string): string | undefined {
	const version = parseVersion(release);
	if (!version) return undefined;
	return `release/${version.major}.${version.minor}`;
}

/**
 * Adds the retirement notice to README.md and site/index.md, adds a Retired
 * section to CHANGELOG.md, and saves the date, the final release, and the
 * alternative in bartleby.toml. Then prints the steps that publish the page and archive the repository.
 */
export async function retire(options: RetireOptions, ctx: Context) {
	const root = ctx.cwd;
	const flags = checkFlags(options, ctx);
	const config = await readProjectConfig(root);
	const retired = textSetting(config, "retired_on");
	if (retired !== undefined) throw errors.alreadyRetired(CONFIG_FILE, retired);

	const git = await readGit(root);
	if (git && git.branch !== "main") throw errors.retireOffMain(git.branch);

	// The page needs a Bartleby whose bartleby.css styles the notice.
	const workflow = await readWorkflow(root, "retire");
	if (workflow?.isOlder)
		throw errors.oldRangeToRetire(
			PAGES_WORKFLOW,
			workflow.runs,
			packageVersion(),
		);

	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	const changelog = await readChangelog(root);
	if (readme === undefined && page === undefined && !changelog)
		throw errors.nothingToRetire();
	const keepsUnreleased = changelog !== undefined && listsUnreleased(changelog);
	if (keepsUnreleased && ctx.prompter.interactive) {
		if (!(await retireAnyway(ctx))) {
			ctx.stdout.write(`${report.releaseFirst}\n`);
			return;
		}
	}

	const name = await textValue(
		"name",
		options.name,
		textSetting(config, "name"),
		{ message: questions.name, initialValue: path.basename(root) },
		ctx,
	);
	const repository = await repositoryValue(flags.repository, config, ctx);
	let release = flags.finalRelease;
	if (release === undefined && changelog)
		release = latestRelease(changelog) ?? null;
	if (release === undefined) release = await askFinalRelease(ctx);
	const alternative = await alternativeValue(flags, config, ctx);

	const published = await publishedAs(root, config);
	const values = {
		name,
		date: flags.date,
		longDate: longDate(flags.date),
		release,
		releaseLink:
			release && (await releaseAddress(release, repository, git, published)),
		repository,
		alternative,
	};

	const plan = new Plan(root);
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

	const outcomes = await runPlan(plan, { dryRun: options.dryRun }, ctx);
	if (keepsUnreleased && !ctx.prompter.interactive)
		ctx.stderr.write(
			`${warnings.unreleasedKept(CHANGELOG_FILE, !options.dryRun)}\n`,
		);
	if (options.dryRun) return;

	const changed = outcomes
		.filter((outcome) => outcome.status !== "unchanged")
		.map((outcome) => shellQuote(outcome.display));
	const steps: Parameters<typeof report.retireNext>[0] = {
		commit: [
			`git add ${changed.join(" ")}`,
			`git commit -m "docs: retire ${name}"`,
			"git push",
		],
		archive: "gh repo archive",
		drafts: [
			"bartleby draft post farewell",
			"bartleby draft microblog farewell",
			"bartleby draft newsletter farewell",
		],
	};
	if (page !== undefined && workflow) {
		const workflowFile = path.basename(PAGES_WORKFLOW);
		const branch = release ? releaseBranch(release) : undefined;
		if (git && branch && release && (await git.hasBranch(branch)))
			steps.page = {
				branch,
				release,
				commands: [
					`git switch ${branch}`,
					"git cherry-pick main",
					"git push",
					`gh workflow run ${workflowFile} --ref ${branch}`,
				],
			};
		else
			steps.page = { commands: [`gh workflow run ${workflowFile} --ref main`] };
	}
	// Only a release was ever published.
	if (release && published.npm) {
		const message = report.npmDeprecation(name, release);
		steps.npm = `npm deprecate ${published.npm} ${shellQuote(message)}`;
	}
	if (release && published.pypi)
		steps.pypi = `https://pypi.org/manage/project/${published.pypi}/settings/`;
	ctx.stdout.write(`${report.retireNext(steps)}\n`);
}
