// Values commands take from a flag, then from bartleby.toml, then from a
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
 * A one-line text setting from its flag, `--<key>`, then from bartleby.toml,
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
 * --author-website, then bartleby.toml, then a question. The README doesn't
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

/**
 * The page's address with a slash at the end of its path, so files beside
 * the page resolve next to it: https://you.github.io/project becomes
 * https://you.github.io/project/. An address that names a file, such as
 * .../index.html, stays as it is.
 */
export function pageUrl(value: string): string {
	const url = new URL(value.trim());
	const namesFile = /\.[a-z0-9]+$/i.test(url.pathname);
	if (!url.pathname.endsWith("/") && !namesFile) url.pathname += "/";
	return url.href;
}

/**
 * The GitHub Pages address for a GitHub repository, such as
 * https://you.github.io/project/ for https://github.com/you/project.
 * Undefined for a repository anywhere else.
 */
export function pagesAddress(repository: string): string | undefined {
	if (!URL.canParse(repository)) return undefined;
	const url = new URL(repository);
	if (url.hostname !== "github.com") return undefined;
	const [owner, repo] = url.pathname.split("/").filter(Boolean);
	if (!owner || !repo) return undefined;
	const host = `${owner.toLowerCase()}.github.io`;
	const name = repo.replace(/\.git$/, "");
	// A repository named you.github.io publishes at the root.
	if (name.toLowerCase() === host) return `https://${host}/`;
	return `https://${host}/${name}/`;
}

/**
 * The project page's address, for its canonical link and social preview:
 * from --url, then bartleby.toml, then a question. The question offers the
 * GitHub Pages address when bartleby.toml has a GitHub repository, or else
 * when `detected`, the repository from the project's files, is one.
 */
export async function urlValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
	detected?: string,
): Promise<string> {
	const flag = "--url";
	if (flagValue !== undefined) {
		const problem = websiteProblem(flagValue);
		if (problem === "notWebsite")
			throw errors.invalidUrl(flag, flagValue.trim());
		if (problem) throw errors.invalidValue(flag, problem);
		return pageUrl(flagValue);
	}
	const saved = textSetting(config, "url");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"url",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return pageUrl(saved);
	}
	let suggested: string | undefined;
	const repository = textSetting(config, "repository") ?? detected;
	if (repository !== undefined) suggested = pagesAddress(repository);
	const answer = await ctx.prompter.text({
		message: questions.url,
		flag,
		setting: "url",
		placeholder: questions.urlHint,
		initialValue: suggested,
		validate: (value) => {
			const problem = websiteProblem(value);
			return problem && problems[problem];
		},
	});
	return pageUrl(answer);
}

/** Today's date where you are, as YYYY-MM-DD. Never the UTC date. */
export function localDate(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
