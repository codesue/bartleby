// A project's version, read from its version files. The project page's footer
// shows it, and `release` changes it in the same files.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, TomlError } from "smol-toml";
import {
	CONFIG_FILE,
	type ProjectConfig,
	textSetting,
	updateConfig,
} from "./config.js";
import { describeFsError, errors } from "./messages.js";
import {
	compareVersions,
	formatPypiVersion,
	formatVersion,
	parsePypiVersion,
	parseVersion,
	type Version,
} from "./semver.js";

/** A file's text, or undefined if it doesn't exist. */
async function readText(
	root: string,
	file: string,
): Promise<string | undefined> {
	try {
		return await readFile(path.join(root, file), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
		throw errors.cannotReadFile(file, describeFsError(error, "read"));
	}
}

/** The "version" in package.json, if it has one. */
async function npmVersion(root: string): Promise<string | undefined> {
	const text = await readText(root, "package.json");
	if (text === undefined) return undefined;
	let manifest: unknown;
	try {
		manifest = JSON.parse(text);
	} catch (error) {
		throw errors.badVersionFile(
			"package.json",
			`it isn't valid JSON (${(error as Error).message})`,
		);
	}
	const version = (manifest as { version?: unknown } | null)?.version;
	return typeof version === "string" && version.trim()
		? version.trim()
		: undefined;
}

/**
 * The version in pyproject.toml's [project] table, if it has one. A project
 * whose version comes from a git tag (dynamic = ["version"]) has none.
 */
async function pypiVersion(root: string): Promise<string | undefined> {
	const text = await readText(root, "pyproject.toml");
	if (text === undefined) return undefined;
	let data: Record<string, unknown>;
	try {
		data = parse(text);
	} catch (error) {
		if (error instanceof TomlError)
			throw errors.badVersionFile(
				"pyproject.toml",
				`line ${error.line} isn't valid TOML`,
			);
		throw error;
	}
	const version = (data.project as { version?: unknown } | undefined)?.version;
	return typeof version === "string" && version.trim()
		? version.trim()
		: undefined;
}

/**
 * The project's version: from package.json, then pyproject.toml, then
 * .bartleby.toml, which holds it until the project has a version file.
 * Undefined if none of them has one.
 */
export async function projectVersion(
	root: string,
	config: ProjectConfig,
): Promise<string | undefined> {
	return (
		(await npmVersion(root)) ??
		(await pypiVersion(root)) ??
		textSetting(config, "version")
	);
}

/** A file that holds the project's version, and how to change it. */
export interface VersionFile {
	/** Relative to the project, such as package.json. */
	file: string;
	/** The version as the file writes it. */
	written: string;
	version: Version;
	/** The file's contents with the version set to `version`. */
	contents(version: Version): string;
}

export interface VersionFiles {
	/** Every file whose version `release` changes, in the order they're written. */
	files: VersionFile[];
	/** The version they share. */
	current: Version;
	/** True when pyproject.toml gets its version from a git tag. */
	versionFromTag: boolean;
}

/** JSON in the same indentation, line endings and final newline as `text`. */
function sameJsonStyle(text: string, data: unknown): string {
	const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? "\t";
	let json = JSON.stringify(data, null, indent);
	if (text.endsWith("\n")) json += "\n";
	return text.includes("\r\n") ? json.replace(/\n/g, "\r\n") : json;
}

function parseJson(file: string, text: string): Record<string, unknown> {
	try {
		const data = JSON.parse(text) as unknown;
		if (typeof data === "object" && data !== null && !Array.isArray(data))
			return data as Record<string, unknown>;
		throw new Error("it should be an object");
	} catch (error) {
		throw errors.badVersionFile(
			file,
			`it isn't valid JSON (${(error as Error).message})`,
		);
	}
}

function readVersion(
	file: string,
	written: string,
	parse: (text: string) => Version | undefined,
): Version {
	const version = parse(written);
	if (!version) throw errors.unknownVersionForm(file, written);
	return version;
}

/** package.json, and package-lock.json when there is one, which npm keeps in step. */
async function npmFiles(root: string): Promise<VersionFile[]> {
	const text = await readText(root, "package.json");
	if (text === undefined) return [];
	const manifest = parseJson("package.json", text);
	if (typeof manifest.version !== "string" || !manifest.version.trim())
		return [];
	const written = manifest.version.trim();
	const files: VersionFile[] = [
		{
			file: "package.json",
			written,
			version: readVersion("package.json", written, parseVersion),
			contents: (version) =>
				sameJsonStyle(text, {
					...manifest,
					version: formatVersion(version),
				}),
		},
	];

	const lockText = await readText(root, "package-lock.json");
	if (lockText !== undefined) {
		const lock = parseJson("package-lock.json", lockText);
		files.push({
			file: "package-lock.json",
			written,
			// npm keeps it in step with package.json, so it isn't compared.
			version: readVersion("package.json", written, parseVersion),
			contents: (version) => {
				const formatted = formatVersion(version);
				const packages = lock.packages as
					| Record<string, Record<string, unknown>>
					| undefined;
				const updated: Record<string, unknown> = { ...lock };
				if ("version" in lock) updated.version = formatted;
				const project = packages?.[""];
				if (packages && project && "version" in project)
					updated.packages = {
						...packages,
						"": { ...project, version: formatted },
					};
				return sameJsonStyle(lockText, updated);
			},
		});
	}
	return files;
}

/** The text with the version in its [project] table replaced. Comments and order stay. */
function setPyprojectVersion(text: string, version: string): string {
	let inProject = false;
	return text
		.split("\n")
		.map((line) => {
			if (/^\s*\[/.test(line)) {
				inProject = /^\s*\[project\]\s*(?:#.*)?\r?$/.test(line);
				return line;
			}
			if (!inProject || !/^\s*version\s*=/.test(line)) return line;
			return line.replace(/(=\s*)(["'])[^"']*\2/, `$1$2${version}$2`);
		})
		.join("\n");
}

/** pyproject.toml, if its [project] table has a version rather than getting it from a tag. */
async function pypiFiles(
	root: string,
): Promise<{ files: VersionFile[]; versionFromTag: boolean }> {
	const text = await readText(root, "pyproject.toml");
	if (text === undefined) return { files: [], versionFromTag: false };
	let data: Record<string, unknown>;
	try {
		data = parse(text);
	} catch (error) {
		if (error instanceof TomlError)
			throw errors.badVersionFile(
				"pyproject.toml",
				`line ${error.line} isn't valid TOML`,
			);
		throw error;
	}
	const project = data.project as
		| { version?: unknown; dynamic?: unknown }
		| undefined;
	const versionFromTag =
		Array.isArray(project?.dynamic) && project.dynamic.includes("version");
	if (typeof project?.version !== "string" || !project.version.trim())
		return { files: [], versionFromTag };
	const written = project.version.trim();
	return {
		versionFromTag: false,
		files: [
			{
				file: "pyproject.toml",
				written,
				version: readVersion("pyproject.toml", written, parsePypiVersion),
				contents: (version) =>
					setPyprojectVersion(text, formatPypiVersion(version)),
			},
		],
	};
}

/**
 * The files `bartleby release` changes: package.json and package-lock.json,
 * pyproject.toml, and .bartleby.toml when it has a version or nothing else
 * does. Fails if they disagree, or if none of them has a version.
 */
export async function readVersionFiles(
	root: string,
	config: ProjectConfig,
): Promise<VersionFiles> {
	const npm = await npmFiles(root);
	const pypi = await pypiFiles(root);
	const files = [...npm, ...pypi.files];

	const saved = textSetting(config, "version");
	if (saved !== undefined) {
		const version = readVersion(CONFIG_FILE, saved, parseVersion);
		files.push({
			file: CONFIG_FILE,
			written: saved,
			version,
			contents: (next) =>
				updateConfig(config, { version: formatVersion(next) }).contents,
		});
	}

	const [first] = files;
	if (!first) throw errors.noVersion(CONFIG_FILE);
	const differs = files.find(
		(file) => compareVersions(file.version, first.version) !== 0,
	);
	if (differs)
		throw errors.versionsDisagree(
			first.file,
			first.written,
			differs.file,
			differs.written,
		);
	return {
		files,
		current: first.version,
		versionFromTag: pypi.versionFromTag,
	};
}
