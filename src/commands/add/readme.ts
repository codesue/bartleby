import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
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
	name?: string;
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
async function resolve(
	key: TextSetting,
	flagValue: string | undefined,
	saved: string | undefined,
	question: Omit<TextQuestion, "flag" | "validate">,
	ctx: Context,
): Promise<string> {
	const flag = `--${key}`;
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
		"name",
		options.name,
		saved("name"),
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
	const settings = updateConfig(config, { ...values });
	const plan = new Plan(ctx.cwd)
		.write("README.md", await renderReadme(values, license, ctx))
		.update(CONFIG_FILE, settings.contents, settings.changed);
	return run(plan, options, ctx);
}
