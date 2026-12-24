// Values commands take from a flag, then from bartleby.toml, then from a
// question, and the checks they share.
import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	type TextSetting,
	textSetting,
} from "./config.js";
import type { Context } from "./context.js";
import { publicFolder } from "./files.js";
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

/**
 * Where `add styles` or `add icon` writes, relative to the project: from
 * --out, then bartleby.toml, or else public/ if there is one, or `fallback`.
 */
export async function directoryValue(
	key: "styles_directory" | "icons_directory",
	flagValue: string | undefined,
	config: ProjectConfig,
	root: string,
	fallback: string,
): Promise<string> {
	if (flagValue !== undefined) {
		// Saved with forward slashes and no computer's own path, so it works for everyone.
		const relative = path.relative(root, path.resolve(root, flagValue));
		return relative.split(path.sep).join("/") || ".";
	}
	return textSetting(config, key) ?? (await publicFolder(root, fallback));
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
 * The author's blog, for a new project page's Writing section: from
 * --author-blog, then bartleby.toml, or else, in a terminal, from a question
 * that can be left empty. Null if there's none.
 */
export async function authorBlogValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<string | null> {
	const flag = "--author-blog";
	if (flagValue !== undefined) {
		const problem = websiteProblem(flagValue);
		if (problem === "notWebsite")
			throw errors.invalidBlog(flag, flagValue.trim());
		if (problem) throw errors.invalidValue(flag, problem);
		return flagValue.trim();
	}
	const saved = textSetting(config, "author_blog");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"author_blog",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return saved;
	}
	if (!ctx.prompter.interactive) return null;
	const answer = await ctx.prompter.text({
		message: questions.authorBlog,
		flag,
		setting: "author_blog",
		placeholder: questions.authorBlogHint,
		validate: (value) => {
			if (value.trim() === "") return undefined;
			const problem = websiteProblem(value);
			return problem && problems[problem];
		},
	});
	return answer.trim() || null;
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

/** The repository from --repository. */
export function repositoryFlag(value: string): string {
	const flag = "--repository";
	const problem = websiteProblem(value);
	if (problem === "notWebsite")
		throw errors.invalidRepository(flag, value.trim());
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
}

/**
 * The project's repository, which drafts, retirement notices, and the version
 * on the project page link to: from --repository, then bartleby.toml, then a
 * question.
 */
export async function repositoryValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<string> {
	if (flagValue !== undefined) return repositoryFlag(flagValue);
	const saved = textSetting(config, "repository");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"repository",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return saved;
	}
	const answer = await ctx.prompter.text({
		message: questions.repository,
		flag: "--repository",
		setting: "repository",
		placeholder: questions.repositoryHint,
		validate: (value) => {
			const problem = websiteProblem(value);
			if (problem === "notWebsite") return problems.notRepository;
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/**
 * The owner and name in a GitHub repository's address, such as you and
 * project in https://github.com/you/project. Undefined for a repository
 * anywhere else.
 */
export function githubRepository(
	repository: string,
): { owner: string; repo: string } | undefined {
	if (!URL.canParse(repository)) return undefined;
	const url = new URL(repository);
	if (url.hostname !== "github.com") return undefined;
	const [owner, name] = url.pathname.split("/").filter(Boolean);
	const repo = name?.replace(/\.git$/, "");
	if (!owner || !repo) return undefined;
	return { owner, repo };
}

/**
 * The GitHub Pages address for a GitHub repository, such as
 * https://you.github.io/project/ for https://github.com/you/project.
 * Undefined for a repository anywhere else.
 */
export function pagesAddress(repository: string): string | undefined {
	const github = githubRepository(repository);
	if (!github) return undefined;
	const host = `${github.owner.toLowerCase()}.github.io`;
	// A repository named you.github.io publishes at the root.
	if (github.repo.toLowerCase() === host) return `https://${host}/`;
	return `https://${host}/${github.repo}/`;
}

/**
 * The project page's address, for its canonical link and social preview:
 * from --page-url, then bartleby.toml, then a question. The question offers the
 * GitHub Pages address when `repository` is on GitHub.
 */
export async function pageUrlValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
	repository: string,
): Promise<string> {
	const flag = "--page-url";
	if (flagValue !== undefined) {
		const problem = websiteProblem(flagValue);
		if (problem === "notWebsite")
			throw errors.invalidPageUrl(flag, flagValue.trim());
		if (problem) throw errors.invalidValue(flag, problem);
		return pageUrl(flagValue);
	}
	const saved = textSetting(config, "page_url");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"page_url",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return pageUrl(saved);
	}
	const answer = await ctx.prompter.text({
		message: questions.pageUrl,
		flag,
		setting: "page_url",
		placeholder: questions.pageUrlHint,
		initialValue: pagesAddress(repository),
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
