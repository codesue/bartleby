// Finding and reading a project's own files, such as package.json or CHANGELOG.md.
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { describeFsError, errors } from "./messages.js";

export const README_FILE = "README.md";

/** The directory for the project page: index.md and the files beside it. */
export const PAGE_DIRECTORY = "site";

/** The page you edit, relative to the project's directory. */
export const PAGE_FILE = `${PAGE_DIRECTORY}/index.md`;

/** HTML for the end of the page's <head>, relative to the project's directory. A page doesn't need one. */
export const HEAD_FILE = `${PAGE_DIRECTORY}/head.html`;

/** The page GitHub Pages shows for an address with nothing at it, in _site/, or in site/ if the project has its own. */
export const NOT_FOUND_FILE = "404.html";

/** True if there's a file or directory at this path. */
export async function exists(file: string): Promise<boolean> {
	const info = await stat(file).catch(() => undefined);
	return info !== undefined;
}

/**
 * A text file's contents, or undefined if it doesn't exist. Any other problem
 * reading it is an error that names `shown`, the path as the reader sees it.
 */
export async function readIfExists(
	file: string,
	shown: string,
): Promise<string | undefined> {
	try {
		return await readFile(file, "utf8");
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		// ENOTDIR: a file stands where one of its directories would be.
		if (code === "ENOENT" || code === "ENOTDIR") return undefined;
		throw errors.cannotReadFile(shown, describeFsError(error, "read"));
	}
}

/** The bytes of a file that exists. A problem reading it is an error that names `shown`. */
export async function readBytes(file: string, shown: string): Promise<Buffer> {
	try {
		return await readFile(file);
	} catch (error) {
		throw errors.cannotReadFile(shown, describeFsError(error, "read"));
	}
}

/**
 * Where a command writes files a website serves, unless --out names a
 * directory: `public` if the project has one, as Astro and Vite sites do, else
 * `fallback`.
 */
export async function publicDirectory(
	root: string,
	fallback: string,
): Promise<string> {
	const info = await stat(path.join(root, "public")).catch(() => undefined);
	if (info?.isDirectory()) return "public";
	return fallback;
}
