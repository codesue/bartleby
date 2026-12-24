// What an existing project's files say about it: its name, description,
// author, license, and keywords. `init` offers these as answers, `add github`
// offers the keywords, and `check` compares them with bartleby.toml. They only
// read the files.
import path from "node:path";
import { README_FILE, readIfExists } from "./files.js";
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
	license?: NamedLicense;
	/** The package's keywords, as its file writes them. */
	keywords?: string[];
}

/** What package.json or pyproject.toml says about a project. */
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

/** What package.json and then pyproject.toml say, for the ones the project has. */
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

/**
 * Reads what the project's files say about it. package.json comes before
 * pyproject.toml, and the README's title comes before a package's name, which
 * is often different from the name people see.
 */
export async function projectDetails(root: string): Promise<ProjectDetails> {
	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	const details: ProjectDetails = {
		name: readme === undefined ? undefined : titleText(readme),
	};
	for (const found of await packageDetails(root)) {
		const { file, license } = found;
		details.name ??= found.name;
		details.description ??= found.description;
		details.author ??= found.authors[0];
		if (license) details.license ??= { file, name: license };
		details.keywords ??= found.keywords;
	}
	return details;
}
