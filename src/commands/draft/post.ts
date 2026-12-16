// bartleby draft post: writes one blog post draft, to dead-letter-office/ or
// the folder named by --out. Moving it into your site is up to you.
import path from "node:path";
import type { Context } from "../../context.js";
import {
	addDraftsCommand,
	DRAFTS_FOLDER,
	planDraftsIgnore,
} from "../../gitignore.js";
import {
	errors,
	problems,
	questions,
	report,
	warnings,
} from "../../messages.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
import { lineProblem } from "../../prompter.js";
import { slugify } from "../../slug.js";
import { render } from "../../templates.js";

export const KINDS = ["note", "build", "essay"] as const;
export type Kind = (typeof KINDS)[number];

/** Past this many characters, search results and link previews may cut a description off. */
export const DESCRIPTION_LIMIT = 160;

export interface DraftPostOptions extends WriteOptions {
	kind?: string;
	description?: string;
	tags?: string;
	date?: string;
	/** The folder to write to. Defaults to dead-letter-office/. */
	out?: string;
}

function parseKind(value: string): Kind {
	const kind = KINDS.find((known) => known === value.trim().toLowerCase());
	if (!kind) throw errors.invalidKind(value);
	return kind;
}

/** Checks a YYYY-MM-DD date, which must be a real day. */
export function parseDate(value: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
	if (!match) throw errors.invalidDate(value);
	const [year, month, day] = match.slice(1).map(Number) as [
		number,
		number,
		number,
	];
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
		throw errors.invalidDate(value);
	return match[0];
}

/** Today's date where you are, as YYYY-MM-DD. Never the UTC date. */
export function localDate(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Tags separated by commas, trimmed, without empty or repeated ones. */
export function parseTags(value: string): string[] {
	const tags = value
		.split(",")
		.map((tag) => tag.trim())
		.filter(Boolean);
	return [...new Set(tags)];
}

/** A flag's value, trimmed. Empty or multi-line values are errors. */
function lineFlag(flag: string, value: string): string {
	const problem = lineProblem(value);
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
}

function titleFlag(value: string): string {
	const title = lineFlag("the title", value);
	if (!slugify(title)) throw errors.emptySlug(title);
	return title;
}

/**
 * Writes dead-letter-office/<slug>.md, or <out>/<slug>.md with --out, with
 * draft: true. Asks for the title, kind, description and tags that weren't
 * passed. In dead-letter-office/, it also makes sure git ignores that folder.
 */
export async function draftPost(
	titleArgument: string | undefined,
	options: DraftPostOptions,
	ctx: Context,
) {
	// Check the arguments before asking anything.
	let title =
		titleArgument === undefined ? undefined : titleFlag(titleArgument);
	let kind = options.kind === undefined ? undefined : parseKind(options.kind);
	const date =
		options.date === undefined ? localDate(ctx.now) : parseDate(options.date);
	if (options.description !== undefined)
		lineFlag("--description", options.description);

	if (title === undefined) {
		if (!ctx.prompter.interactive)
			throw errors.missingArgument("title", 'bartleby draft post "My title"');
		title = (
			await ctx.prompter.text({
				message: questions.title,
				flag: "title",
				placeholder: questions.titleHint,
				validate: (value) => {
					const problem = lineProblem(value);
					if (problem) return problems[problem];
					return slugify(value) ? undefined : problems.noSlug;
				},
			})
		).trim();
	}
	if (kind === undefined)
		kind = ctx.prompter.interactive
			? await ctx.prompter.select<Kind>({
					message: questions.kind,
					flag: "--kind",
					options: KINDS.map((value) => ({
						value,
						hint: questions.kindHints[value],
					})),
					initialValue: "note",
				})
			: "note";
	const description =
		options.description === undefined
			? (
					await ctx.prompter.text({
						message: questions.description,
						flag: "--description",
						placeholder: questions.descriptionHint,
						validate: (value) => {
							const problem = lineProblem(value);
							return problem && problems[problem];
						},
					})
				).trim()
			: lineFlag("--description", options.description);
	let tags: string[] = [];
	if (options.tags !== undefined) tags = parseTags(options.tags);
	else if (ctx.prompter.interactive)
		tags = parseTags(
			await ctx.prompter.text({
				message: questions.tags,
				flag: "--tags",
				placeholder: questions.tagsHint,
				validate: (value) =>
					lineProblem(value) === "multiline" ? problems.multiline : undefined,
			}),
		);

	const drafts = path.resolve(ctx.cwd, DRAFTS_FOLDER);
	const folder = path.resolve(ctx.cwd, options.out ?? DRAFTS_FOLDER);
	const file = path.join(folder, `${slugify(title)}.md`);
	const plan = new Plan(ctx.cwd);
	plan.write(
		file,
		await render("draft/post.md.njk", {
			title,
			date,
			description,
			tags,
			kind,
		}),
	);
	const global = await ctx.globalIgnore();
	const addsIgnore =
		folder === drafts && (await planDraftsIgnore(plan, ctx.cwd, global));

	const preferNot = options.preferNot ?? false;
	const outcomes = await run(plan, options, ctx);
	const length = [...description].length;
	if (length > DESCRIPTION_LIMIT)
		ctx.stderr.write(
			`${warnings.longDescription(plan.display(file), length, DESCRIPTION_LIMIT)}\n`,
		);
	const written = outcomes.some(
		(outcome) =>
			outcome.file.path === file &&
			(outcome.status === "new" || outcome.status === "replace"),
	);
	if (addsIgnore)
		ctx.stdout.write(`${report.globalIgnoreTip(addDraftsCommand(global))}\n`);
	if (written && !preferNot)
		ctx.stdout.write(
			`${folder === drafts ? report.draftNext : report.draftNextOut}\n`,
		);
}
