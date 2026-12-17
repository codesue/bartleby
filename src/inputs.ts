// Values commands take from a flag, then from .bartleby.toml, then from a
// question, and the checks they share.
import {
	CONFIG_FILE,
	type ProjectConfig,
	type TextSetting,
	textSetting,
} from "./config.js";
import type { Context } from "./context.js";
import { errors, problems, questions } from "./messages.js";
import { lineProblem, type TextQuestion } from "./prompter.js";

/** A flag's value, trimmed. Empty or multi-line values are errors. */
export function lineFlag(flag: string, value: string): string {
	const problem = lineProblem(value);
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
}

/**
 * A one-line text setting from its flag, `--<key>`, then from .bartleby.toml,
 * then from a question. A flag that is empty or spans lines is an error.
 */
export async function textValue(
	key: TextSetting,
	flagValue: string | undefined,
	saved: string | undefined,
	question: Omit<TextQuestion, "flag" | "setting" | "validate">,
	ctx: Context,
): Promise<string> {
	const flag = `--${key}`;
	if (flagValue !== undefined) return lineFlag(flag, flagValue);
	if (saved !== undefined) return saved;
	const answer = await ctx.prompter.text({
		...question,
		flag,
		setting: key,
		validate: (value) => {
			const problem = lineProblem(value);
			return problem && problems[problem];
		},
	});
	return answer.trim();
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
 * --author-website, then .bartleby.toml, then a question. The README doesn't
 * use it.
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
		setting: "author_website",
		placeholder: questions.authorWebsiteHint,
		validate: (value) => {
			const problem = websiteProblem(value);
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/** Today's date where you are, as YYYY-MM-DD. Never the UTC date. */
export function localDate(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
