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
import { likelyRepository } from "./details.js";
import type { BartlebyError } from "./errors.js";
import { publicDirectory } from "./files.js";
import { pagesAddress } from "./github.js";
import { errors, problems, questions, webAddress } from "./messages.js";
import { lineProblem, type TextQuestion } from "./prompter.js";

/**
 * The values a command can't go on without: the flag for each one, and what
 * the flag or bartleby.toml gives it, or undefined if neither does.
 */
export type Needs = Record<string, unknown>;

/** The flag for an option: --page-url for pageUrl. */
export const flagFor = (key: string) =>
	`--${key.replace(/[A-Z]/g, "-$&").toLowerCase()}`;

/** The flags in `needs` with no value. */
export function missingFlags(needs: Needs): string[] {
	return Object.keys(needs).filter((flag) => needs[flag] === undefined);
}

/**
 * Outside a terminal, fails on every missing value in `needs` at once, so
 * nobody has to run the command again to find the next one.
 */
export function checkMissing(needs: Needs, ctx: Context): void {
	if (ctx.prompter.interactive) return;
	const missing = missingFlags(needs);
	if (missing.length > 0)
		throw errors.missingValues(missing, ctx.prompter.noInput);
}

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
	question: Omit<TextQuestion, "flag" | "validate">,
	ctx: Context,
): Promise<string> {
	const flag = `--${key}`;
	if (flagValue !== undefined) return lineFlag(flag, flagValue);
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
		const directory = path.resolve(root, directoryFlag("--out", flagValue));
		const relative = path.relative(root, directory);
		return relative.split(path.sep).join("/") || ".";
	}
	return textSetting(config, key) ?? (await publicDirectory(root, fallback));
}

/** A directory from a flag. An empty one, such as from an unset shell variable, is an error. */
export function directoryFlag(flag: string, value: string): string {
	if (!value.trim()) throw errors.emptyDirectory(flag);
	return value;
}

/** Whether `value` is a full web address, such as https://example.com. */
function isWebAddress(value: string): boolean {
	if (!URL.canParse(value)) return false;
	const url = new URL(value);
	return (url.protocol === "https:" || url.protocol === "http:") && !!url.host;
}

/**
 * A web address from a flag, trimmed. `invalid` makes the error for one that
 * isn't a full address.
 */
export function addressFlag(
	flag: string,
	value: string,
	invalid: (flag: string, value: string) => BartlebyError,
): string {
	const address = lineFlag(flag, value);
	if (!isWebAddress(address)) throw invalid(flag, address);
	return address;
}

/** A web address saved in bartleby.toml, or undefined if it's missing. One that isn't a full address is an error. */
export function savedAddress(
	config: ProjectConfig,
	key: TextSetting,
): string | undefined {
	const saved = textSetting(config, key);
	if (saved === undefined || isWebAddress(saved)) return saved;
	throw errors.badSavedValue(CONFIG_FILE, key, saved, webAddress);
}

/** Shown under a question about a web address while it's asked. */
export function addressProblem(value: string): string | undefined {
	const problem = lineProblem(value);
	if (problem) return problems[problem];
	return isWebAddress(value.trim()) ? undefined : problems.notWebsite;
}

/** The same, for a web address that can be left empty. */
export function optionalAddressProblem(value: string): string | undefined {
	if (value.trim() === "") return undefined;
	return addressProblem(value);
}

/** The author's website from --author-website. */
export function authorWebsiteFlag(value: string): string {
	return addressFlag("--author-website", value, errors.invalidWebsite);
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
	if (flagValue !== undefined) return authorWebsiteFlag(flagValue);
	const saved = savedAddress(config, "author_website");
	if (saved !== undefined) return saved;
	const answer = await ctx.prompter.text({
		message: questions.authorWebsite,
		flag: "--author-website",
		placeholder: questions.authorWebsiteHint,
		validate: addressProblem,
	});
	return answer.trim();
}

/** The author's blog from --author-blog. */
export function authorBlogFlag(value: string): string {
	return addressFlag("--author-blog", value, errors.invalidBlog);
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
	if (flagValue !== undefined) return authorBlogFlag(flagValue);
	const saved = savedAddress(config, "author_blog");
	if (saved !== undefined) return saved;
	if (!ctx.prompter.interactive) return null;
	const answer = await ctx.prompter.text({
		message: questions.authorBlog,
		flag: "--author-blog",
		placeholder: questions.authorBlogHint,
		validate: optionalAddressProblem,
	});
	return answer.trim() || null;
}

/** The repository from --repository. */
export function repositoryFlag(value: string): string {
	return addressFlag("--repository", value, errors.invalidRepository);
}

/**
 * The project's repository, which drafts, retirement notices, and the version
 * on the project page link to: from --repository, then bartleby.toml, then a
 * question. The question offers the GitHub repository in package.json, or else
 * the one that the origin remote leads to.
 */
export async function repositoryValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<string> {
	if (flagValue !== undefined) return repositoryFlag(flagValue);
	const saved = savedAddress(config, "repository");
	if (saved !== undefined) return saved;
	const answer = await ctx.prompter.text({
		message: questions.repository,
		flag: "--repository",
		placeholder: questions.repositoryHint,
		initialValue: await likelyRepository(root),
		validate: (value) => {
			const problem = addressProblem(value);
			// Show a repository as the example, not a website.
			if (problem === problems.notWebsite) return problems.notRepository;
			return problem;
		},
	});
	return answer.trim();
}

/**
 * The page's address with a slash at the end of its path, so files beside
 * the page resolve next to it: https://you.github.io/project becomes
 * https://you.github.io/project/. An address that names an HTML file, such as
 * .../index.html, stays as it is. Any other dot is part of a project's name,
 * as in https://you.github.io/sketch.js.
 */
export function pageUrl(value: string): string {
	const url = new URL(value.trim());
	const namesFile = /\.html?$/i.test(url.pathname);
	if (!url.pathname.endsWith("/") && !namesFile) url.pathname += "/";
	return url.href;
}

/** The project page's address from --page-url. */
export function pageUrlFlag(value: string): string {
	return pageUrl(addressFlag("--page-url", value, errors.invalidPageUrl));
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
	if (flagValue !== undefined) return pageUrlFlag(flagValue);
	const saved = savedAddress(config, "page_url");
	if (saved !== undefined) return pageUrl(saved);
	const answer = await ctx.prompter.text({
		message: questions.pageUrl,
		flag: "--page-url",
		placeholder: questions.pageUrlHint,
		initialValue: pagesAddress(repository),
		validate: addressProblem,
	});
	return pageUrl(answer);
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
