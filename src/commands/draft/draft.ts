// bartleby draft <format> <template>: one draft for you to finish, in
// .bartleby/drafts/ or the directory named by --out. Bartleby never publishes,
// posts, or sends it.
import path from "node:path";
import {
	CHANGELOG_FILE,
	type Changelog,
	latestRelease,
	readChangelog,
	released,
	releases,
} from "../../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { likelyName } from "../../details.js";
import { type FullLinks, warnLinks, withFullLinks } from "../../full-links.js";
import { releaseLink } from "../../github.js";
import {
	DRAFTS_DIRECTORY,
	FAREWELL_DIRECTORY,
	planBartlebyIgnore,
} from "../../gitignore.js";
import {
	checkMissing,
	directoryFlag,
	lineFlag,
	localDate,
	type Needs,
	parseDate,
	projectOffers,
	repositoryFlag,
	repositoryValue,
	textValue,
} from "../../inputs.js";
import {
	answerProblems,
	errors,
	help,
	questions,
	report,
	warnings,
} from "../../messages.js";
import { isInside, Plan, runPlan, type WriteOptions } from "../../plan.js";
import { lineProblem } from "../../prompter.js";
import { slugify } from "../../slug.js";
import { printSteps } from "../../steps.js";
import { render } from "../../templates.js";
import { findLeftBehind, warnLeftBehind } from "../left-behind.js";
import {
	changelogSummary,
	characterCount,
	parseTags,
	plainText,
	type ReleaseHistory,
	releaseFlag,
	releaseHistory,
	releaseProblem,
	slugFlag,
	slugProblem,
} from "./inputs.js";

export const FORMATS = ["post", "microblog", "newsletter"] as const;
export type Format = (typeof FORMATS)[number];

/** Each format's file extension. Its template is templates/draft/<format>.<extension>.njk. */
export const EXTENSIONS: Record<Format, string> = {
	post: "md",
	microblog: "txt",
	newsletter: "md",
};

/** Past this many characters, search results and link previews might cut a description off. */
const DESCRIPTION_LIMIT = 160;

/** Bluesky's limit, which is lower than Mastodon's. */
const MICROBLOG_LIMIT = 300;

export interface DraftOptions extends WriteOptions {
	title?: string;
	description?: string;
	tags?: string;
	date?: string;
	/** The directory the draft goes in. Defaults to .bartleby/drafts/. */
	out?: string;
	subject?: string;
	releaseVersion?: string;
	name?: string;
	repository?: string;
}

export type DraftFlag = Exclude<keyof DraftOptions, keyof WriteOptions>;

/** How each flag is written on the command line, and its help. */
export const FLAGS: Record<DraftFlag, { syntax: string; help: string }> = {
	title: { syntax: "--title <title>", help: help.draft.title },
	description: {
		syntax: "--description <text>",
		help: help.draft.descriptionOption,
	},
	tags: { syntax: "--tags <list>", help: help.draft.tags },
	date: { syntax: "--date <date>", help: help.draft.date },
	out: { syntax: "--out <dir>", help: help.draft.out },
	subject: { syntax: "--subject <text>", help: help.draft.subject },
	releaseVersion: {
		syntax: "--release-version <version>",
		help: help.draft.releaseVersion,
	},
	name: {
		syntax: "--name <name>",
		help: help.draft.name,
	},
	repository: { syntax: "--repository <url>", help: help.draft.repository },
};

const POST: DraftFlag[] = ["title", "description", "tags", "date", "out"];
const RELEASE: DraftFlag[] = ["releaseVersion", "name", "repository"];
const FAREWELL: DraftFlag[] = ["name", "repository"];
const SUBJECT: DraftFlag[] = ["subject", "out"];

export type TemplateName = "note" | "build" | "essay" | "release" | "farewell";

export interface DraftTemplate {
	name: TemplateName;
	/** The formats it comes in, and the flags it takes in each. */
	formats: Partial<Record<Format, DraftFlag[]>>;
}

/**
 * Every draft command is a template in a format, such as `draft post note`.
 * To add a template, add a row here, a branch to each format's .njk file,
 * and its help to help.draft.templates.
 */
export const TEMPLATES: DraftTemplate[] = [
	{
		name: "note",
		formats: { post: POST, microblog: SUBJECT, newsletter: SUBJECT },
	},
	{ name: "build", formats: { post: POST } },
	{ name: "essay", formats: { post: POST } },
	{
		name: "release",
		formats: {
			post: [...RELEASE, ...POST],
			microblog: [...RELEASE, "out"],
			newsletter: [...RELEASE, "out"],
		},
	},
	{
		name: "farewell",
		formats: {
			post: [...FAREWELL, ...POST],
			microblog: [...FAREWELL, "out"],
			newsletter: [...FAREWELL, "out"],
		},
	},
];

/** The flags' values, checked before anything is asked. */
interface Flags {
	title?: string;
	description?: string;
	tags?: string[];
	date: string;
	out?: string;
	subject?: string;
	releaseVersion?: string;
	name?: string;
	repository?: string;
}

function checkFlags(options: DraftOptions, ctx: Context): Flags {
	const check = <T>(value: string | undefined, parse: (value: string) => T) =>
		value === undefined ? undefined : parse(value);
	return {
		title: check(options.title, (value) => slugFlag("--title", value)),
		description: check(options.description, (value) =>
			lineFlag("--description", value),
		),
		tags: check(options.tags, parseTags),
		date: check(options.date, parseDate) ?? localDate(ctx.now),
		out: check(options.out, (value) => directoryFlag("--out", value)),
		subject: check(options.subject, (value) => slugFlag("--subject", value)),
		releaseVersion: check(options.releaseVersion, releaseFlag),
		name: check(options.name, (value) => lineFlag("--name", value)),
		repository: check(options.repository, repositoryFlag),
	};
}

/** The values a draft needs. A post about a project has a title of its own. */
function draftNeeds(
	format: Format,
	template: TemplateName,
	flags: Flags,
	config: ProjectConfig,
): Needs {
	const needs: Needs = {};
	const isAboutProject = template === "release" || template === "farewell";
	if (template === "release") needs["--release-version"] = flags.releaseVersion;
	if (isAboutProject) {
		needs["--name"] = flags.name ?? textSetting(config, "name");
		needs["--repository"] =
			flags.repository ?? textSetting(config, "repository");
	}
	if (format === "post") {
		if (!isAboutProject) needs["--title"] = flags.title;
		needs["--description"] = flags.description;
	} else if (!isAboutProject) needs["--subject"] = flags.subject;
	return needs;
}

/** The project a release or farewell is about. */
interface Project {
	name: string;
	repository: string;
}

interface Release extends Project {
	version: string;
	/** The changelog's summary of the version: plain text for a microblog post, and Markdown for the rest. */
	summary: string;
	/** The links in a Markdown summary. */
	links?: FullLinks;
	/** The release's page, or undefined for a repository that isn't on GitHub. */
	link: string | undefined;
}

/** The project's name and repository, from flags, bartleby.toml, or questions. */
async function projectValues(
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<Project> {
	const name = await textValue(
		"name",
		flags.name,
		textSetting(config, "name"),
		{ message: questions.name, initialValue: likelyName(ctx.cwd)?.value },
		ctx,
	);
	const repository = await repositoryValue(
		flags.repository,
		config,
		ctx.cwd,
		ctx,
	);
	return { name, repository };
}

/**
 * The changelog's summary of a release. Its links to files get the files' full
 * addresses at the release's tag, except in a microblog post, which has no links.
 */
async function draftSummary(
	changes: string,
	format: Format,
	repository: string,
	version: string,
	root: string,
): Promise<{ summary: string; links?: FullLinks }> {
	const summary = changelogSummary(changes);
	if (format === "microblog") return { summary: plainText(summary) };
	const links = await withFullLinks(summary, root, repository, `v${version}`);
	return { summary: links.text, links };
}

/** The changelog that a draft about a release takes its changes from. Fails if there isn't one. */
async function changelogToDraft(
	flags: Flags,
	ctx: Context,
): Promise<Changelog> {
	const changelog = await readChangelog(ctx.cwd);
	if (!changelog)
		throw errors.noChangelogToDraft(CHANGELOG_FILE, flags.releaseVersion);
	return changelog;
}

/** What a draft about a release needs: the project's name, the changes, and the link to the notes. */
async function releaseValues(
	format: Format,
	changelog: Changelog,
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<Release> {
	const version =
		flags.releaseVersion ??
		(
			await ctx.prompter.text({
				message: questions.releaseVersion,
				flag: "--release-version",
				placeholder: questions.releaseVersionHint,
				initialValue: latestRelease(changelog),
				validate: releaseProblem,
			})
		).trim();
	// A typed version is checked by releaseProblem; this formats it, as in v0.1.0 → 0.1.0.
	const release = releaseFlag(version);
	const changes = released(changelog, release);
	if (!changes) throw errors.notInChangelog(CHANGELOG_FILE, release);

	const project = await projectValues(flags, config, ctx);
	const { summary, links } = await draftSummary(
		changes,
		format,
		project.repository,
		release,
		ctx.cwd,
	);
	return {
		...project,
		version: release,
		summary,
		links,
		link: releaseLink(project.repository, release),
	};
}

interface Farewell extends Project {
	/** The releases in the changelog, if it has any. */
	releases: ReleaseHistory | null;
}

/** What a farewell needs: the project's name and repository, and its releases. */
async function farewellValues(
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<Farewell> {
	const changelog = await readChangelog(ctx.cwd);
	const project = await projectValues(flags, config, ctx);
	const history = changelog ? releaseHistory(releases(changelog)) : undefined;
	return { ...project, releases: history ?? null };
}

interface Post {
	title: string;
	description: string;
	tags: string[];
}

/**
 * A post's title, description, and tags, asking for any that weren't passed.
 * A post about a release is titled after it, as in "Demo 0.1.0", and a
 * farewell as in "Retiring Demo", unless you say otherwise.
 */
async function postValues(
	flags: Flags,
	defaultTitle: string | undefined,
	ctx: Context,
): Promise<Post> {
	const { prompter } = ctx;
	let title = flags.title;
	if (title === undefined && defaultTitle && !prompter.interactive)
		title = defaultTitle;
	title ??= (
		await prompter.text({
			message: questions.title,
			flag: "--title",
			placeholder: questions.titleHint,
			initialValue: defaultTitle,
			validate: slugProblem,
		})
	).trim();
	const description =
		flags.description ??
		(
			await prompter.text({
				message: questions.description,
				flag: "--description",
				placeholder: questions.descriptionHint,
				validate: (value) => {
					const problem = lineProblem(value);
					return problem && answerProblems[problem];
				},
			})
		).trim();
	let tags = flags.tags ?? [];
	if (flags.tags === undefined && prompter.interactive)
		tags = parseTags(
			await prompter.text({
				message: questions.tags,
				flag: "--tags",
				placeholder: questions.tagsHint,
				validate: (value) =>
					lineProblem(value) === "multiline"
						? answerProblems.multiline
						: undefined,
			}),
		);
	return { title, description, tags };
}

/** What a draft about a subject is about, from --subject or a question. */
async function subjectValue(flags: Flags, ctx: Context): Promise<string> {
	if (flags.subject !== undefined) return flags.subject;
	const answer = await ctx.prompter.text({
		message: questions.subject,
		flag: "--subject",
		placeholder: questions.subjectHint,
		validate: slugProblem,
	});
	return answer.trim();
}

/** What goes in a draft. Which values it has depends on its template and format. */
interface DraftValues {
	release?: Release;
	farewell?: Farewell;
	/** The title that a release or farewell starts with. */
	defaultTitle?: string;
	post?: Post;
	subject?: string;
}

/** Gathers the values a draft needs, asking for any that weren't passed. */
async function draftValues(
	format: Format,
	template: TemplateName,
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<DraftValues> {
	// No flag makes up for a missing changelog, so this comes before the flags.
	let changelog: Changelog | undefined;
	if (template === "release") changelog = await changelogToDraft(flags, ctx);
	const latest = changelog && latestRelease(changelog);
	await checkMissing(draftNeeds(format, template, flags, config), ctx, {
		...projectOffers(flags, config, ctx.cwd),
		"--release-version": () =>
			latest ? { value: latest, from: CHANGELOG_FILE } : undefined,
	});

	const values: DraftValues = {};
	if (changelog) {
		const release = await releaseValues(format, changelog, flags, config, ctx);
		values.release = release;
		values.defaultTitle = `${release.name} ${release.version}`;
	}
	if (template === "farewell") {
		const farewell = await farewellValues(flags, config, ctx);
		values.farewell = farewell;
		values.defaultTitle = questions.farewellTitle(farewell.name);
	}
	const isAboutProject = values.release || values.farewell;
	if (format === "post")
		values.post = await postValues(flags, values.defaultTitle, ctx);
	else if (!isAboutProject) values.subject = await subjectValue(flags, ctx);
	return values;
}

/**
 * Where a draft goes, as an absolute path. `out` is the directory from --out.
 * In .bartleby/drafts/, a release or farewell has a directory of its own. With
 * --out there's none, so what the draft is about goes in the file's name.
 */
function draftFile(
	format: Format,
	{ release, farewell, defaultTitle, post, subject }: DraftValues,
	out: string | undefined,
	cwd: string,
): string {
	let directory = path.resolve(cwd, DRAFTS_DIRECTORY);
	if (release) directory = path.join(directory, release.version);
	if (farewell) directory = path.resolve(cwd, FAREWELL_DIRECTORY);
	if (out !== undefined) directory = path.resolve(cwd, out);
	const extension = EXTENSIONS[format];
	if (post) return path.join(directory, `${slugify(post.title)}.${extension}`);
	let about = subject;
	if (out !== undefined) about ??= defaultTitle;
	if (about)
		return path.join(directory, `${slugify(about)}-${format}.${extension}`);
	return path.join(directory, `${format}.${extension}`);
}

function renderDraft(
	format: Format,
	template: TemplateName,
	date: string,
	{ release, farewell, defaultTitle, post, subject }: DraftValues,
): Promise<string> {
	const project = release ?? farewell;
	return render(`draft/${format}.${EXTENSIONS[format]}.njk`, {
		template,
		title: post?.title ?? subject ?? defaultTitle,
		subject: subject ?? null,
		date,
		description: post?.description ?? null,
		tags: post?.tags ?? [],
		name: project?.name ?? null,
		repository: project?.repository ?? null,
		version: release?.version ?? null,
		summary: release?.summary ?? null,
		link: release?.link ?? null,
		releases: farewell?.releases ?? null,
	});
}

/** Warns about a description or a microblog post in `file` that's over its limit. */
function warnTooLong(
	format: Format,
	file: string,
	post: Post | undefined,
	contents: string,
	ctx: Context,
): void {
	if (post) {
		const length = [...post.description].length;
		if (length > DESCRIPTION_LIMIT)
			ctx.stderr.write(
				`${warnings.longDescription(file, length, DESCRIPTION_LIMIT)}\n`,
			);
	}
	if (format === "microblog") {
		const length = characterCount(contents.trim());
		if (length > MICROBLOG_LIMIT)
			ctx.stderr.write(
				`${warnings.longMicroblog(file, length, MICROBLOG_LIMIT)}\n`,
			);
	}
}

/**
 * Writes one draft: a post to .bartleby/drafts/<slug>.md, a microblog post or
 * newsletter about a subject to .bartleby/drafts/<slug>-<format>.<extension>,
 * any draft about a release into .bartleby/drafts/<version>/, beside its
 * release notes, and any farewell into .bartleby/drafts/farewell/. With --out,
 * it goes in that directory instead.
 */
export async function draft(
	format: Format,
	template: TemplateName,
	options: DraftOptions,
	ctx: Context,
) {
	const flags = checkFlags(options, ctx);
	const config = await readProjectConfig(ctx.cwd);
	const values = await draftValues(format, template, flags, config, ctx);
	const file = draftFile(format, values, flags.out, ctx.cwd);
	const contents = await renderDraft(format, template, flags.date, values);

	const plan = new Plan(ctx.cwd).write(file, contents);
	const project = values.release ?? values.farewell;
	const settings: Settings = {
		name: project?.name,
		repository: project?.repository,
	};
	const { contents: saved, changed } = updateConfig(config, settings);
	if (changed.length > 0) plan.update(CONFIG_FILE, saved, changed);
	const inDrafts = isInside(path.resolve(ctx.cwd, DRAFTS_DIRECTORY), file);
	if (inDrafts) await planBartlebyIgnore(plan, ctx.cwd);

	const leftBehind = await findLeftBehind(config, settings, plan, ctx);
	const outcomes = await runPlan(plan, options, ctx);
	const links = values.release?.links;
	if (links && format !== "microblog")
		warnLinks(links, plan.display(file), format, options.dryRun ?? false, ctx);
	warnTooLong(format, plan.display(file), values.post, contents, ctx);
	warnLeftBehind(leftBehind, options, ctx);
	const written = outcomes.some(
		(outcome) =>
			outcome.file.path === file &&
			(outcome.status === "new" || outcome.status === "replace"),
	);
	if (written && !options.dryRun)
		printSteps([{ text: nextStep(format, inDrafts) }], ctx);
}

function nextStep(format: Format, inDrafts: boolean): string {
	if (format === "microblog") return report.microblogNext;
	if (format === "newsletter") return report.newsletterNext;
	return inDrafts ? report.draftNext : report.draftNextOut;
}
