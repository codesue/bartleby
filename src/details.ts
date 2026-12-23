// What an existing project's files say about it: its name, description,
// author, repository, and license. `init` offers these as answers. It only
// reads the files.
import path from "node:path";
import { readIfExists } from "./files.js";
import { originUrl } from "./git.js";
import { titleText } from "./site.js";
import { readPackageJson, readPyproject } from "./versions.js";

/** The license a project's package.json or pyproject.toml names. */
export interface NamedLicense {
	/** The file that names it. */
	file: string;
	/** As the file writes it, such as MIT or MIT License. */
	name: string;
}

export interface ProjectDetails {
	name?: string;
	description?: string;
	/** The author's name, without the email address. */
	author?: string;
	/** The repository's web address, such as https://github.com/you/project. */
	repository?: string;
	license?: NamedLicense;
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

/**
 * A repository's web address, from any form that package.json or git writes,
 * such as github:you/project or git@github.com:you/project.git.
 */
export function repositoryAddress(repository: string): string {
	const short = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(repository);
	if (short) return `https://github.com/${short[1]}`;
	const ssh = /^(?:git\+)?(?:ssh:\/\/)?git@([^:/]+)[:/](.+)$/.exec(repository);
	if (ssh) return `https://${ssh[1]}/${ssh[2]}`;
	return repository.replace(/^git(\+https?)?:\/\//, "https://");
}

/** The license package.json names. UNLICENSED is npm's word for having none. */
function npmLicense(manifest: unknown): NamedLicense | undefined {
	const name = line(field(manifest, "license"));
	if (name === undefined || name.toUpperCase() === "UNLICENSED")
		return undefined;
	return { file: "package.json", name };
}

/** The license in pyproject.toml: its license field, or else a classifier. */
function pypiLicense(project: unknown): NamedLicense | undefined {
	const license = field(project, "license");
	const classifiers = field(project, "classifiers");
	const classifier = Array.isArray(classifiers)
		? classifiers.map(line).find((text) => text?.startsWith("License ::"))
		: undefined;
	const name =
		line(license) ??
		line(field(license, "text")) ??
		line(classifier?.split("::").at(-1));
	return name === undefined ? undefined : { file: "pyproject.toml", name };
}

/**
 * Reads what the project's files say about it. package.json comes before
 * pyproject.toml, and the README's title comes before a package's name, which
 * is often different from the name people see.
 */
export async function projectDetails(root: string): Promise<ProjectDetails> {
	const readme = await readIfExists(path.join(root, "README.md"), "README.md");
	const manifest = (await readPackageJson(root))?.data;
	const project = (await readPyproject(root))?.data.project;
	const authors = field(project, "authors");
	const firstAuthor = Array.isArray(authors) ? authors[0] : undefined;
	const repository =
		line(manifest?.repository) ??
		line(field(manifest?.repository, "url")) ??
		(await originUrl(root));
	return {
		name:
			(readme === undefined ? undefined : titleText(readme)) ??
			unscoped(line(manifest?.name)) ??
			line(field(project, "name")),
		description:
			line(manifest?.description) ?? line(field(project, "description")),
		author: npmAuthor(manifest?.author) ?? line(field(firstAuthor, "name")),
		repository: repository && repositoryAddress(repository),
		license: npmLicense(manifest) ?? pypiLicense(project),
	};
}
