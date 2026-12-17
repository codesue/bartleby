import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	type TextSetting,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { type License, savedLicense } from "../../license.js";
import { errors, problems, questions } from "../../messages.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
import { lineProblem, type TextQuestion } from "../../prompter.js";
import { render } from "../../templates.js";

export interface ReadmeOptions {
	projectName?: string;
	tagline?: string;
	summary?: string;
	author?: string;
}

export interface AddReadmeOptions extends ReadmeOptions, WriteOptions {}

export interface ReadmeValues {
	name: string;
	tagline: string;
	summary: string;
	/** The name in the copyright notice or license. */
	author: string;
}

/**
 * A value from its flag, then from .bartleby.toml, then from a question.
 * A flag that is empty or spans lines is an error.
 */
export async function resolve(
	key: TextSetting,
	flagValue: string | undefined,
	saved: string | undefined,
	question: Omit<TextQuestion, "flag" | "validate">,
	ctx: Context,
): Promise<string> {
	const flag = `--${key.replaceAll("_", "-")}`;
	if (flagValue !== undefined) {
		const problem = lineProblem(flagValue);
		if (problem) throw errors.invalidValue(flag, problem);
		return flagValue.trim();
	}
	if (saved !== undefined) return saved;
	const answer = await ctx.prompter.text({
		...question,
		flag,
		validate: (value) => {
			const problem = lineProblem(value);
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/**
 * The name, tagline, summary and author, asking for any that weren't passed or saved.
 * `root` is the project folder, whose name is offered as the project's name.
 */
export async function readmeValues(
	options: ReadmeOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<ReadmeValues> {
	const saved = (key: TextSetting) => textSetting(config, key);
	const name = await resolve(
		"project_name",
		options.projectName,
		saved("project_name"),
		{ message: questions.name, initialValue: path.basename(root) },
		ctx,
	);
	const tagline = await resolve(
		"tagline",
		options.tagline,
		saved("tagline"),
		{ message: questions.tagline, placeholder: questions.taglineHint },
		ctx,
	);
	const summary = await resolve(
		"summary",
		options.summary,
		saved("summary"),
		{ message: questions.summary, placeholder: questions.summaryHint },
		ctx,
	);
	const author = await resolve(
		"author",
		options.author,
		saved("author"),
		{ message: questions.author },
		ctx,
	);
	return { name, tagline, summary, author };
}

/** Whether `value` is a full web address, such as https://example.com. */
export function isWebsite(value: string): boolean {
	if (!URL.canParse(value)) return false;
	const url = new URL(value);
	return (url.protocol === "https:" || url.protocol === "http:") && !!url.host;
}

/** The problem with a web address, such as the author website, if it has one. */
export function websiteProblem(
	value: string,
): "empty" | "multiline" | "notWebsite" | undefined {
	const problem = lineProblem(value);
	if (problem) return problem;
	if (!isWebsite(value.trim())) return "notWebsite";
	return undefined;
}

/**
 * The author's website, which the byline on the project page links to: from
 * --author-website, then .bartleby.toml, then a question. `new` and `add site`
 * ask for it after the author; the README doesn't use it.
 */
export async function authorWebsiteValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<string> {
	const flag = "--author-website";
	if (flagValue !== undefined) {
		const problem = websiteProblem(flagValue);
		if (problem === "notWebsite")
			throw errors.invalidWebsite(flag, flagValue.trim());
		if (problem) throw errors.invalidValue(flag, problem);
		return flagValue.trim();
	}
	const saved = textSetting(config, "author_website");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"author_website",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return saved;
	}
	const answer = await ctx.prompter.text({
		message: questions.authorWebsite,
		flag,
		placeholder: questions.authorWebsiteHint,
		validate: (value) => {
			const problem = websiteProblem(value);
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/** The README values as .bartleby.toml saves them. */
export function readmeSettings(values: ReadmeValues): Settings {
	return {
		project_name: values.name,
		tagline: values.tagline,
		summary: values.summary,
		author: values.author,
	};
}

/** README.md, ending with a License section if the project has one, else Copyright. */
export function renderReadme(
	values: ReadmeValues,
	license: License | undefined,
	ctx: Context,
): Promise<string> {
	return render("readme/README.md.njk", {
		...values,
		license: license ?? null,
		year: ctx.now.getFullYear(),
		author: values.author,
	});
}

/**
 * Writes README.md from the name, tagline, summary and author, and saves
 * them in .bartleby.toml so running it again asks nothing.
 */
export async function addReadme(options: AddReadmeOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const license = savedLicense(config);
	const values = await readmeValues(options, config, ctx.cwd, ctx);
	const settings = updateConfig(config, readmeSettings(values));
	const plan = new Plan(ctx.cwd)
		.write("README.md", await renderReadme(values, license, ctx))
		.update(CONFIG_FILE, settings.contents, settings.changed);
	return run(plan, options, ctx);
}
