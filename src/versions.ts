// A project's version, read from its version files. The project page's footer
// shows it, and `release` changes it in the same files.
import path from "node:path";
import { parse, TomlError } from "smol-toml";
import {
	CONFIG_FILE,
	type ProjectConfig,
	textSetting,
	updateConfig,
} from "./config.js";
import { readIfExists } from "./files.js";
import { errors } from "./messages.js";
import {
	compareVersions,
	formatPypiVersion,
	formatVersion,
	parsePypiVersion,
	parseVersion,
	type Version,
} from "./semver.js";

/** The version a new project starts at. */
export const FIRST_VERSION = "0.1.0-dev.0";

/** A version file's text and what it holds. */
interface Source {
	text: string;
	data: Record<string, unknown>;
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

function parseToml(file: string, text: string): Record<string, unknown> {
	try {
		return parse(text);
	} catch (error) {
		if (error instanceof TomlError)
			throw errors.badVersionFile(file, `line ${error.line} isn't valid TOML`);
		throw error;
	}
}

/** package.json, or undefined if there's none. */
export const readPackageJson = (root: string) => readJson(root, "package.json");

/** A JSON file in the project, or undefined if there's none. */
async function readJson(
	root: string,
	file: string,
): Promise<Source | undefined> {
	const text = await readIfExists(path.join(root, file), file);
	return text === undefined ? undefined : { text, data: parseJson(file, text) };
}

/** pyproject.toml, or undefined if there's none. */
export async function readPyproject(root: string): Promise<Source | undefined> {
	const file = "pyproject.toml";
	const text = await readIfExists(path.join(root, file), file);
	return text === undefined ? undefined : { text, data: parseToml(file, text) };
}

/** pyproject.toml's [project] table, which holds its name and version. */
function projectTable(pyproject: Source | undefined) {
	return pyproject?.data.project as
		| { name?: unknown; version?: unknown; dynamic?: unknown }
		| undefined;
}

/** A version field's text, trimmed, or undefined if it's missing or empty. */
function versionText(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * The project's version as its files write it: from package.json, then
 * pyproject.toml, then bartleby.toml, which holds it until the project has a
 * version file. Undefined if none of them has one. Unlike readVersionFiles,
 * it takes any form of version and doesn't check that the files agree.
 */
export async function projectVersion(
	root: string,
	config: ProjectConfig,
): Promise<string | undefined> {
	return (
		versionText((await readPackageJson(root))?.data.version) ??
		versionText(projectTable(await readPyproject(root))?.version) ??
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
	/** Where pyproject.toml gets its version, if it doesn't have one itself. */
	dynamicVersion?: DynamicVersion;
	/** package.json's contents, if the project has one, for its name and publish settings. */
	packageJson?: Record<string, unknown>;
	/** pyproject.toml's [project] table, if it has one, for the package's name. */
	pyproject?: { name?: unknown };
}

/** JSON in the same indentation, line endings, and final newline as `text`. */
function sameJsonStyle(text: string, data: unknown): string {
	const indent = /^([ \t]+)"/m.exec(text)?.[1] ?? "\t";
	let json = JSON.stringify(data, null, indent);
	if (text.endsWith("\n")) json += "\n";
	return text.includes("\r\n") ? json.replace(/\n/g, "\r\n") : json;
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

/** package.json, and package-lock.json when there is one, which npm keeps at the same version. */
async function npmFiles(
	root: string,
	manifest: Source | undefined,
): Promise<VersionFile[]> {
	const written = versionText(manifest?.data.version);
	if (!manifest || written === undefined) return [];
	const current = readVersion("package.json", written, parseVersion);
	const files: VersionFile[] = [
		{
			file: "package.json",
			written,
			version: current,
			contents: (version) =>
				sameJsonStyle(manifest.text, {
					...manifest.data,
					version: formatVersion(version),
				}),
		},
	];

	const lockFile = await readJson(root, "package-lock.json");
	if (lockFile !== undefined) {
		const { text: lockText, data: lock } = lockFile;
		files.push({
			file: "package-lock.json",
			written,
			// npm keeps it at package.json's version, so there's nothing to compare.
			version: current,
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

/**
 * The text with the version in its [project] table replaced. Comments and
 * order stay. A version that can't be changed on its own line, such as one in
 * triple quotes, is an error.
 */
function setPyprojectVersion(text: string, version: string): string {
	let inProject = false;
	const edited = text
		.split("\n")
		.map((line) => {
			if (/^\s*\[/.test(line)) {
				inProject = /^\s*\[\s*project\s*\]\s*(?:#.*)?\r?$/.test(line);
				return line;
			}
			if (!inProject || !/^\s*version\s*=/.test(line)) return line;
			return line.replace(/(=\s*)(["'])[^"']*\2/, `$1$2${version}$2`);
		})
		.join("\n");
	if (pyprojectVersion(edited) !== version)
		throw errors.cannotSetVersion("pyproject.toml");
	return edited;
}

/** The version in this pyproject.toml text, or undefined if it has none or isn't valid TOML. */
function pyprojectVersion(text: string): string | undefined {
	try {
		const data = parse(text);
		return versionText(projectTable({ text, data })?.version);
	} catch {
		return undefined;
	}
}

/** Where a pyproject.toml with dynamic = ["version"] gets its version. */
export interface DynamicVersion {
	/** The file or Python name with the version, such as src/demo/about.py or demo.__version__. Undefined if Bartleby can't tell, such as for a git tag. */
	source?: string;
}

/** A value inside nested tables, such as tool.hatch.version.path. Undefined if it isn't there. */
function valueAt(data: unknown, keys: string[]): unknown {
	let value = data;
	for (const key of keys) {
		if (typeof value !== "object" || value === null) return undefined;
		value = (value as Record<string, unknown>)[key];
	}
	return value;
}

/** Where Hatch, PDM, and setuptools keep the setting for a version in a file. */
const VERSION_SOURCES = [
	["tool", "hatch", "version", "path"],
	["tool", "pdm", "version", "path"],
	["tool", "setuptools", "dynamic", "version", "attr"],
	["tool", "setuptools", "dynamic", "version", "file"],
];

/** Where pyproject.toml gets its version, or undefined if it isn't dynamic. */
function dynamicVersion({ data, text }: Source): DynamicVersion | undefined {
	const dynamic = projectTable({ data, text })?.dynamic;
	if (!Array.isArray(dynamic) || !dynamic.includes("version")) return undefined;
	const sources = VERSION_SOURCES.flatMap((keys) => valueAt(data, keys));
	return { source: sources.map(versionText).find(Boolean) };
}

/** pyproject.toml, if its [project] table has a version rather than getting it from somewhere else. */
function pypiFiles(pyproject: Source | undefined): {
	files: VersionFile[];
	dynamicVersion?: DynamicVersion;
} {
	if (!pyproject) return { files: [] };
	const written = versionText(projectTable(pyproject)?.version);
	if (written === undefined)
		return { files: [], dynamicVersion: dynamicVersion(pyproject) };
	const { text } = pyproject;
	return {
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

/** A version as `file` writes it: PyPI's form in pyproject.toml, npm's everywhere else. */
export function writtenIn(file: string, version: Version): string {
	return file === "pyproject.toml"
		? formatPypiVersion(version)
		: formatVersion(version);
}

/**
 * The files `bartleby release` changes: package.json and package-lock.json,
 * pyproject.toml, and bartleby.toml when it has a version or nothing else
 * does. Fails if they disagree, or if none of them has a version.
 */
export async function readVersionFiles(
	root: string,
	config: ProjectConfig,
): Promise<VersionFiles> {
	const manifest = await readJson(root, "package.json");
	const pyproject = await readPyproject(root);
	const npm = await npmFiles(root, manifest);
	const pypi = pypiFiles(pyproject);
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
	if (differs) {
		// bartleby.toml is always last, and holds a version only until a version file has one.
		const fix =
			differs.file === CONFIG_FILE
				? "deleteB"
				: {
						aInB: writtenIn(differs.file, first.version),
						bInA: writtenIn(first.file, differs.version),
					};
		throw errors.versionsDisagree(
			first.file,
			first.written,
			differs.file,
			differs.written,
			fix,
		);
	}
	return {
		files,
		current: first.version,
		dynamicVersion: pypi.dynamicVersion,
		packageJson: manifest?.data,
		pyproject: projectTable(pyproject),
	};
}
