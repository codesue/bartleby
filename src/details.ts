// The details in an existing project's files: its name, description, author,
// license, and keywords. `init`, `add readme`, and `add site` offer these as
// answers, `add github` offers the keywords, and `check` compares them with
// bartleby.toml. The functions that start with "likely" work out what a question
// offers, and so what the error suggests when Bartleby can't ask. They only read
// the files and git.
import path from "node:path";
import { BartlebyError } from "./errors.js";
import { exists, README_FILE, readIfExists } from "./files.js";
import { gitName, readGit } from "./git.js";
import {
	nameFromAddress,
	packageRepositoryName,
	pagesAddress,
} from "./github.js";
import { loadCharter, toInitial } from "./icon.js";
import { titleText } from "./site.js";
import { readPackageJson, readPyproject } from "./versions.js";

/** An answer that a question offers. */
export interface Suggestion {
	value: string;
	/** Where it came from, as it reads after "from", such as package.json. */
	from: string;
}

/** The license a project's package.json or pyproject.toml names. */
export interface NamedLicense {
	/** The file that names it. */
	file: string;
	/** As the file writes it, such as MIT or MIT License. */
	name: string;
}

export interface ProjectDetails {
	name?: Suggestion;
	description?: Suggestion;
	/** The author's name, without the email address. */
	author?: Suggestion;
	license?: NamedLicense;
	/** The package's keywords, as its file writes them. */
	keywords?: string[];
}

/** The project details in package.json or pyproject.toml. */
export interface PackageDetails {
	file: "package.json" | "pyproject.toml";
	name?: string;
	description?: string;
	/** The authors' names, without their email addresses. Empty if it has none. */
	authors: string[];
	license?: string;
	keywords?: string[];
}

/** A value's text on one line, or undefined if it isn't text or is empty. */
function line(value: unknown): string | undefined {
	if (typeof value !== "string") return undefined;
	return value.replace(/\s+/g, " ").trim() || undefined;
}

/** A value from an object, or undefined if `value` isn't an object. */
function field(value: unknown, key: string): unknown {
	if (typeof value !== "object" || value === null) return undefined;
	return (value as Record<string, unknown>)[key];
}

/** A package's name without its scope: bartleby for @codesue/bartleby. */
function unscoped(name: string | undefined): string | undefined {
	return line(name?.replace(/^@[^/]*\//, ""));
}

/** The name in a package.json author, such as "Ada Lovelace <ada@example.com>". */
function npmAuthor(author: unknown): string | undefined {
	const text = line(author) ?? line(field(author, "name"));
	return line(text?.replace(/[<(].*$/, ""));
}

/** The license package.json names. UNLICENSED is npm's word for having none. */
function npmLicense(manifest: unknown): string | undefined {
	const name = line(field(manifest, "license"));
	return name?.toUpperCase() === "UNLICENSED" ? undefined : name;
}

/** The license in pyproject.toml: its license field, or else a classifier. */
function pypiLicense(project: unknown): string | undefined {
	const license = field(project, "license");
	const classifiers = field(project, "classifiers");
	const classifier = Array.isArray(classifiers)
		? classifiers.map(line).find((text) => text?.startsWith("License ::"))
		: undefined;
	return (
		line(license) ??
		line(field(license, "text")) ??
		line(classifier?.split("::").at(-1))
	);
}

/** The keywords in package.json or pyproject.toml's [project] table. */
function keywords(source: unknown): string[] | undefined {
	const list = field(source, "keywords");
	if (!Array.isArray(list)) return undefined;
	const found = list.flatMap((keyword) => line(keyword) ?? []);
	return found.length > 0 ? found : undefined;
}

/** The details in package.json, then pyproject.toml, for the ones the project has. */
export async function packageDetails(root: string): Promise<PackageDetails[]> {
	const found: PackageDetails[] = [];
	const manifest = (await readPackageJson(root))?.data;
	if (manifest) {
		const author = npmAuthor(manifest.author);
		found.push({
			file: "package.json",
			name: unscoped(line(manifest.name)),
			description: line(manifest.description),
			authors: author === undefined ? [] : [author],
			license: npmLicense(manifest),
			keywords: keywords(manifest),
		});
	}
	const project = (await readPyproject(root))?.data.project;
	if (project) {
		const authors = field(project, "authors");
		const names = Array.isArray(authors)
			? authors.flatMap((author) => line(field(author, "name")) ?? [])
			: [];
		found.push({
			file: "pyproject.toml",
			name: line(field(project, "name")),
			description: line(field(project, "description")),
			authors: names,
			license: pypiLicense(project),
			keywords: keywords(project),
		});
	}
	return found;
}

/** A value and where it came from, or undefined if there's no value. */
function suggestion(
	value: string | undefined,
	from: string,
): Suggestion | undefined {
	return value === undefined ? undefined : { value, from };
}

/**
 * Reads the project's details from its files. package.json comes before
 * pyproject.toml, and the README's title comes before a package's name, which
 * is often different from the name people see. If no file names the author,
 * it's the name in your git settings.
 */
export async function projectDetails(root: string): Promise<ProjectDetails> {
	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	const title = readme === undefined ? undefined : titleText(readme)?.plain;
	const details: ProjectDetails = { name: suggestion(title, README_FILE) };
	for (const found of await packageDetails(root)) {
		const { file, license } = found;
		details.name ??= suggestion(found.name, file);
		details.description ??= suggestion(found.description, file);
		details.author ??= suggestion(found.authors[0], file);
		if (license) details.license ??= { file, name: license };
		details.keywords ??= found.keywords;
	}
	details.author ??= await likelyAuthor(root);
	return details;
}

/**
 * The same, for a command that only offers what it finds. Empty if one of the
 * files has a problem, because the command can go on without them.
 */
export async function offeredDetails(root: string): Promise<ProjectDetails> {
	try {
		return await projectDetails(root);
	} catch (error) {
		if (error instanceof BartlebyError) return {};
		throw error;
	}
}

/** The owner and name of the GitHub repository that origin leads to, such as you/project. */
async function originName(root: string): Promise<string | undefined> {
	// Without .git here, git would answer for a repository this directory is in.
	if (!(await exists(path.join(root, ".git")))) return undefined;
	const origin = (await readGit(root))?.origin;
	return origin && nameFromAddress(origin);
}

/**
 * The address of the project's GitHub repository, such as
 * https://github.com/you/project, from package.json or else from the origin
 * remote. Undefined if neither one is on GitHub.
 */
export async function likelyRepository(
	root: string,
): Promise<Suggestion | undefined> {
	const address = (name: string) => `https://github.com/${name}`;
	const manifest = (await readPackageJson(root))?.data;
	const { name } = packageRepositoryName(manifest?.repository);
	if (name) return { value: address(name), from: "package.json" };
	const origin = await originName(root);
	if (origin) return { value: address(origin), from: "the origin remote" };
	return undefined;
}

/** The project's name: the one in `details`, or else the name of `root`, its directory. */
export function likelyName(
	root: string,
	details: ProjectDetails = {},
): Suggestion | undefined {
	if (details.name) return details.name;
	return suggestion(line(path.basename(root)), "the directory's name");
}

/** The name in your git settings, as git reads them in `directory`, which must exist. */
export async function likelyAuthor(
	directory: string,
): Promise<Suggestion | undefined> {
	return suggestion(line(await gitName(directory)), "your git settings");
}

/** The site's address on GitHub Pages, if `repository` is on GitHub. */
export function likelySiteUrl(repository: string): Suggestion | undefined {
	return suggestion(pagesAddress(repository), "the repository's address");
}

/**
 * The first letter of `name`, as a capital. Undefined if Charter doesn't have
 * it, because Bartleby couldn't draw the icon. `nameFrom` describes the
 * name.
 */
export async function likelyInitial(
	name: string,
	nameFrom = "the name",
): Promise<Suggestion | undefined> {
	const letter = name.normalize("NFC").match(/\p{L}/u)?.[0];
	const initial = letter && toInitial(letter);
	if (!initial || !(await loadCharter()).hasChar(initial)) return undefined;
	return { value: initial, from: `the first letter of ${nameFrom}` };
}
