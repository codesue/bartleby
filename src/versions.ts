// A project's version, read from its version files. The project page's footer
// shows it; `release` will read and bump the same files.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, TomlError } from "smol-toml";
import { type ProjectConfig, textSetting } from "./config.js";
import { describeFsError, errors } from "./messages.js";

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
