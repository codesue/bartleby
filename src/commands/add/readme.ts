import path from "node:path";
import {
	AUTHOR,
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
import type { TextQuestion } from "../../prompter.js";
import { render } from "../../templates.js";

export interface ReadmeOptions {
	name?: string;
	tagline?: string;
	summary?: string;
}

export interface AddReadmeOptions extends ReadmeOptions, WriteOptions {}

export interface ReadmeValues {
	name: string;
	tagline: string;
	summary: string;
}

/** Returns the problem with a value, if it has one. */
function problemWith(value: string): "empty" | "multiline" | undefined {
	if (!value.trim()) return "empty";
	if (/[\r\n]/.test(value)) return "multiline";
	return undefined;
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
		const problem = problemWith(flagValue);
		if (problem) throw errors.invalidValue(flag, problem);
		return flagValue.trim();
	}
	if (saved !== undefined) return saved;
	const answer = await ctx.prompter.text({
		...question,
		flag,
		validate: (value) => {
			const problem = problemWith(value);
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/**
 * The name, tagline and summary, asking for any that weren't passed or saved.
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
	return { name, tagline, summary };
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
		author: AUTHOR,
	});
}

/**
 * Writes README.md from the name, tagline and summary, and saves them in
 * .bartleby.toml so running it again asks nothing.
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
