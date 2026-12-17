// bartleby draft <format> <template>: one draft for you to finish, in
// dead-letter-office/ or, for a post, the folder named by --out. Bartleby
// never publishes, posts or sends it.
import path from "node:path";
import {
	CHANGELOG_FILE,
	latestRelease,
	readChangelog,
	released,
} from "../../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import {
	addDraftsCommand,
	DRAFTS_FOLDER,
	planDraftsIgnore,
} from "../../gitignore.js";
import {
	errors,
	help,
	problems,
	questions,
	report,
	warnings,
} from "../../messages.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
import { lineProblem } from "../../prompter.js";
import { slugify } from "../../slug.js";
import { render } from "../../templates.js";
import { resolve } from "../add/readme.js";
import {
	characterCount,
	lineFlag,
	localDate,
	parseDate,
	parseTags,
	plainChanges,
	releaseFlag,
	releaseLink,
	releaseProblem,
	repositoryFlag,
	repositoryValue,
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

/** Past this many characters, search results and link previews may cut a description off. */
export const DESCRIPTION_LIMIT = 160;

/** Bluesky's limit, which is lower than Mastodon's. */
export const MICROBLOG_LIMIT = 300;

export interface DraftOptions extends WriteOptions {
	title?: string;
	description?: string;
	tags?: string;
	date?: string;
	/** The folder a post goes in. Defaults to dead-letter-office/. */
	out?: string;
	subject?: string;
	releaseVersion?: string;
	projectName?: string;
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
	projectName: {
		syntax: "--project-name <name>",
		help: help.draft.projectName,
	},
	repository: { syntax: "--repository <url>", help: help.draft.repository },
};

const POST: DraftFlag[] = ["title", "description", "tags", "date", "out"];
const RELEASE: DraftFlag[] = ["releaseVersion", "projectName", "repository"];
const SUBJECT: DraftFlag[] = ["subject"];

export type TemplateName = "note" | "build" | "essay" | "release";

export interface DraftTemplate {
	name: TemplateName;
	/** The formats it comes in, and the flags it takes in each. */
	formats: Partial<Record<Format, DraftFlag[]>>;
}

/**
 * Every draft command is a template in a format, such as `draft post note`.
 * To add a template, add a row here, a branch to each format's .njk file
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
			microblog: RELEASE,
			newsletter: RELEASE,
		},
	},
];

/** The flags' values, checked before anything is asked. */
interface Flags {
	title?: string;
	description?: string;
	tags?: string[];
	date: string;
	subject?: string;
	releaseVersion?: string;
	projectName?: string;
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
		subject: check(options.subject, (value) => slugFlag("--subject", value)),
		releaseVersion: check(options.releaseVersion, releaseFlag),
		projectName: check(options.projectName, (value) =>
			lineFlag("--project-name", value),
		),
		repository: check(options.repository, repositoryFlag),
	};
}

interface Release {
	name: string;
	version: string;
	/** The version's section in the changelog, as Markdown. */
	changes: string;
	repository: string;
	link: string;
}

/** What a draft about a release needs: the project's name, the changes and the link to the notes. */
async function releaseValues(
	flags: Flags,
	config: ProjectConfig,
	ctx: Context,
): Promise<Release> {
	const changelog = await readChangelog(ctx.cwd);
	const version =
		flags.releaseVersion ??
		(
			await ctx.prompter.text({
				message: questions.releaseVersion,
				flag: "--release-version",
				placeholder: questions.releaseVersionHint,
				initialValue: changelog && latestRelease(changelog),
				validate: releaseProblem,
			})
		).trim();
	// A typed version is checked by releaseProblem; this formats it, as in v0.1.0 → 0.1.0.
	const release = releaseFlag(version);
	if (!changelog) throw errors.noChangelogToDraft(CHANGELOG_FILE, release);
	const changes = released(changelog, release);
	if (!changes) throw errors.notInChangelog(CHANGELOG_FILE, release);

	const name = await resolve(
		"project_name",
		flags.projectName,
		textSetting(config, "project_name"),
		{ message: questions.name, initialValue: path.basename(ctx.cwd) },
		ctx,
	);
	const repository = flags.repository ?? (await repositoryValue(config, ctx));
	return {
		name,
		version: release,
		changes,
		repository,
		link: releaseLink(repository, release),
	};
}

interface Post {
	title: string;
	description: string;
	tags: string[];
}

/**
 * A post's title, description and tags, asking for any that weren't passed.
 * A post about a release is titled after it, as in "Demo 0.1.0", unless you
 * say otherwise.
 */
async function postValues(
	flags: Flags,
	releaseTitle: string | undefined,
	ctx: Context,
): Promise<Post> {
	const { prompter } = ctx;
	let title = flags.title;
	if (title === undefined && releaseTitle && !prompter.interactive)
		title = releaseTitle;
	title ??= (
		await prompter.text({
			message: questions.title,
			flag: "--title",
			placeholder: questions.titleHint,
			initialValue: releaseTitle,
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
					return problem && problems[problem];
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
					lineProblem(value) === "multiline" ? problems.multiline : undefined,
			}),
		);
	return { title, description, tags };
}

/**
 * Writes one draft: a post to dead-letter-office/<slug>.md (or <out>/<slug>.md),
 * a microblog post or newsletter about a subject to
 * dead-letter-office/<slug>-<format>.<extension>, and any draft about a
 * release into dead-letter-office/<version>/, beside its release notes.
 */
export async function draft(
	format: Format,
	template: TemplateName,
	options: DraftOptions,
	ctx: Context,
) {
	const flags = checkFlags(options, ctx);
	const config = await readProjectConfig(ctx.cwd);
	const release =
		template === "release"
			? await releaseValues(flags, config, ctx)
			: undefined;

	const releaseTitle = release && `${release.name} ${release.version}`;
	let post: Post | undefined;
	let subject: string | undefined;
	if (format === "post") post = await postValues(flags, releaseTitle, ctx);
	else if (!release)
		subject =
			flags.subject ??
			(
				await ctx.prompter.text({
					message: questions.subject,
					flag: "--subject",
					placeholder: questions.subjectHint,
					validate: slugProblem,
				})
			).trim();

	const drafts = path.resolve(ctx.cwd, DRAFTS_FOLDER);
	const folder = release ? path.join(drafts, release.version) : drafts;
	const extension = EXTENSIONS[format];
	let file = path.join(folder, `${format}.${extension}`);
	if (subject)
		file = path.join(folder, `${slugify(subject)}-${format}.${extension}`);
	if (post) {
		const out =
			options.out === undefined ? folder : path.resolve(ctx.cwd, options.out);
		file = path.join(out, `${slugify(post.title)}.${extension}`);
	}
	const contents = await render(`draft/${format}.${extension}.njk`, {
		template,
		title: post?.title ?? subject ?? releaseTitle,
		subject: subject ?? null,
		date: flags.date,
		description: post?.description ?? null,
		tags: post?.tags ?? [],
		name: release?.name ?? null,
		version: release?.version ?? null,
		changes: release?.changes ?? null,
		changeItems: release ? plainChanges(release.changes) : [],
		link: release?.link ?? null,
	});

	const plan = new Plan(ctx.cwd).write(file, contents);
	if (release) {
		const settings = updateConfig(config, {
			project_name: release.name,
			repository: release.repository,
		});
		if (settings.changed.length > 0)
			plan.update(CONFIG_FILE, settings.contents, settings.changed);
	}
	const inDrafts = !path.relative(drafts, file).startsWith("..");
	const global = await ctx.globalIgnore();
	const addsIgnore =
		inDrafts && (await planDraftsIgnore(plan, ctx.cwd, global));

	const outcomes = await run(plan, options, ctx);
	if (post) {
		const length = [...post.description].length;
		if (length > DESCRIPTION_LIMIT)
			ctx.stderr.write(
				`${warnings.longDescription(plan.display(file), length, DESCRIPTION_LIMIT)}\n`,
			);
	}
	if (format === "microblog") {
		const length = characterCount(contents.trim());
		if (length > MICROBLOG_LIMIT)
			ctx.stderr.write(
				`${warnings.longMicroblog(plan.display(file), length, MICROBLOG_LIMIT)}\n`,
			);
	}
	if (addsIgnore)
		ctx.stdout.write(`${report.globalIgnoreTip(addDraftsCommand(global))}\n`);
	const written = outcomes.some(
		(outcome) =>
			outcome.file.path === file &&
			(outcome.status === "new" || outcome.status === "replace"),
	);
	if (written && !options.preferNot)
		ctx.stdout.write(`${nextStep(format, inDrafts)}\n`);
}

function nextStep(format: Format, inDrafts: boolean): string {
	if (format === "microblog") return report.microblogNext;
	if (format === "newsletter") return report.newsletterNext;
	return inDrafts ? report.draftNext : report.draftNextOut;
}
