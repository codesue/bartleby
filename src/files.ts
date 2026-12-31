// Finding, reading, and writing a project's own files, such as package.json or CHANGELOG.md.
import { constants } from "node:fs";
import {
	access,
	chmod,
	mkdir,
	readdir,
	readFile,
	realpath,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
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

/**
 * An empty file in _site/. When GitHub Pages publishes a site from a branch, it
 * leaves out anything that starts with an underscore, unless this file is there.
 */
export const NO_JEKYLL_FILE = ".nojekyll";

/** True if there's a file or directory at this path. */
export async function exists(file: string): Promise<boolean> {
	const info = await stat(file).catch(() => undefined);
	return info !== undefined;
}

/**
 * True if there's a file or directory at this path, with the same capital
 * letters. On a Mac, Setup.md also finds setup.md, but on GitHub it doesn't.
 * Outside `root`, capital letters don't count.
 */
export async function existsOnGitHub(
	root: string,
	file: string,
): Promise<boolean> {
	if (!(await exists(file))) return false;
	const parts = path.relative(root, file).split(path.sep).filter(Boolean);
	if (parts[0] === ".." || path.isAbsolute(parts[0] ?? "")) return true;
	let directory = root;
	for (const part of parts) {
		const names = await readdir(directory);
		// The same accented letter can be written in two ways.
		const name = part.normalize();
		if (!names.some((other) => other.normalize() === name)) return false;
		directory = path.join(directory, part);
	}
	return true;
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

/** The file that a link leads to, or `file` itself if it isn't a link or doesn't exist. */
async function followLink(file: string): Promise<string> {
	return realpath(file).catch(() => file);
}

/** Fails if `file` can't be written. Creates nothing. */
export async function checkCanWrite(file: string): Promise<void> {
	const target = await followLink(file);
	if (await exists(target)) await access(target, constants.W_OK);
	let directory = path.dirname(target);
	while (!(await exists(directory))) directory = path.dirname(directory);
	await access(directory, constants.W_OK);
}

/**
 * Writes a file and any directories it needs. The contents go in a copy next to
 * the file, which then takes its place, so a write that fails never leaves half
 * a file. An existing file keeps its permissions, and a link stays a link.
 */
export async function writeWholeFile(
	file: string,
	contents: string | Uint8Array,
): Promise<void> {
	await mkdir(path.dirname(file), { recursive: true });
	const target = await followLink(file);
	const existing = await stat(target).catch(() => undefined);
	const copy = `${target}.bartleby-tmp`;
	try {
		await writeFile(copy, contents);
		if (existing) await chmod(copy, existing.mode);
		await rename(copy, target);
	} catch (error) {
		await rm(copy, { force: true }).catch(() => undefined);
		throw error;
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
