import path from "node:path";
import {
	CONFIG_FILE,
	readProjectConfig,
	type TextSetting,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { errors, problems, questions } from "../../messages.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
import type { TextQuestion } from "../../prompter.js";
import { render } from "../../templates.js";

export interface AddReadmeOptions extends WriteOptions {
	name?: string;
	tagline?: string;
	summary?: string;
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
 * Writes README.md from the name, tagline and summary, and saves them in
 * .bartleby.toml so running it again asks nothing.
 */
export async function addReadme(options: AddReadmeOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const saved = (key: TextSetting) => textSetting(config, key);

	const name = await resolve(
		"name",
		options.name,
		saved("name"),
		{ message: questions.name, initialValue: path.basename(ctx.cwd) },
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

	const readme = await render("readme/README.md.njk", {
		name,
		tagline,
		summary,
		year: ctx.now.getFullYear(),
	});
	const settings = updateConfig(config, { name, tagline, summary });
	const plan = new Plan(ctx.cwd)
		.write("README.md", readme)
		.update(CONFIG_FILE, settings.contents, settings.changed);
	return run(plan, options, ctx);
}
