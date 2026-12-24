// Finding and reading a project's own files, such as package.json or CHANGELOG.md.
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { describeFsError, errors } from "./messages.js";

export const README_FILE = "README.md";

/** The folder for the project page: index.md and the files beside it. */
export const PAGE_FOLDER = "site";

/** The page you edit, relative to the project's folder. */
export const PAGE_FILE = `${PAGE_FOLDER}/index.md`;

/** True if there's a file or folder at this path. */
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
		// ENOTDIR: a file stands where one of its folders would be.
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
 * Where a command writes files a website serves, unless --out names a folder:
 * `public` if the project has one, as Astro and Vite sites do, else `fallback`.
 */
export async function publicFolder(
	root: string,
	fallback: string,
): Promise<string> {
	const info = await stat(path.join(root, "public")).catch(() => undefined);
	if (info?.isDirectory()) return "public";
	return fallback;
}
