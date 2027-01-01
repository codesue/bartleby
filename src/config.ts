// bartleby.toml: a project's settings. Commands read their defaults from it
// and save the answers they're given, so nothing is asked twice.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parse, stringify, TomlError } from "smol-toml";
import { exists, readIfExists } from "./files.js";
import { errors, SETTINGS_GUIDE } from "./messages.js";

export const CONFIG_FILE = "bartleby.toml";

/**
 * The comment at the top of a new bartleby.toml, for people and coding agents.
 * It has the package's full name, because bartleby on npm is another project.
 */
const HEADER = `# Bartleby's settings for this project. Commands read their defaults from here.
# Other files repeat some of these values, such as the README, icons, and social preview.
# To change a setting everywhere, follow the steps in
# ${SETTINGS_GUIDE}#change-a-setting
# Then check the project:
#   npx @codesue/bartleby check

`;

/** Settings stored as text. Other keys in the file are kept as they are. */
export type TextSetting =
	| "name"
	| "tagline"
	| "author"
	| "author_website"
	| "initial"
	| "accent"
	| "license"
	| "version"
	| "repository"
	| "site_url"
	| "docs_directory"
	| "styles_directory"
	| "icons_directory"
	| "social_preview_directory"
	| "retired_on"
	| "final_release"
	| "alternative"
	| "alternative_url";

/** Settings stored as a list of text. */
export type ListSetting =
	"registries" | "topics" | "footer_links" | "ignored_warnings";

/** Settings that are true or false. */
export type BooleanSetting = "install_globally";

export type Settings = Partial<
	Record<TextSetting, string> &
		Record<ListSetting, string[]> &
		Record<BooleanSetting, boolean>
>;

export interface ProjectConfig {
	/** Everything in the file, including keys this version doesn't use. */
	raw: Record<string, unknown>;
	/** The file as it is on disk, or undefined if there is none. */
	text?: string;
}

/**
 * The project that `directory` is in: the nearest directory with a
 * bartleby.toml, from `directory` up to the top of its git repository.
 * Returns `directory` itself if there's none, or outside a repository.
 */
export async function findProject(directory: string): Promise<string> {
	let project: string | undefined;
	let current = directory;
	while (true) {
		if (!project && (await exists(path.join(current, CONFIG_FILE))))
			project = current;
		// In a worktree or a submodule, .git is a file.
		if (await exists(path.join(current, ".git"))) return project ?? directory;
		const parent = path.dirname(current);
		if (parent === current) return directory;
		current = parent;
	}
}

export async function readProjectConfig(cwd: string): Promise<ProjectConfig> {
	const text = await readIfExists(path.join(cwd, CONFIG_FILE), CONFIG_FILE);
	if (text === undefined) return { raw: {} };
	try {
		return { raw: parse(text), text };
	} catch (error) {
		if (error instanceof TomlError) {
			const reason = (error.message.split("\n")[0] ?? "")
				.replace(/^Invalid TOML document: /, "")
				.trim();
			throw errors.badConfig(CONFIG_FILE, error.line, reason);
		}
		throw error;
	}
}

/** A saved text setting, or undefined if it's missing or empty. */
export function textSetting(
	config: ProjectConfig,
	key: TextSetting,
): string | undefined {
	const value = config.raw[key];
	if (value === undefined) return undefined;
	if (typeof value !== "string") throw errors.badConfigValue(CONFIG_FILE, key);
	return value.trim() || undefined;
}

/** A saved list setting, or undefined if it's missing. */
export function listSetting(
	config: ProjectConfig,
	key: ListSetting,
): string[] | undefined {
	const value = config.raw[key];
	if (value === undefined) return undefined;
	if (!Array.isArray(value) || !value.every((item) => typeof item === "string"))
		throw errors.badConfigList(CONFIG_FILE, key);
	return value;
}

/** A saved true or false setting, or undefined if it's missing. */
export function booleanSetting(
	config: ProjectConfig,
	key: BooleanSetting,
): boolean | undefined {
	const value = config.raw[key];
	if (value === undefined) return undefined;
	if (typeof value !== "boolean")
		throw errors.badConfigBoolean(CONFIG_FILE, key);
	return value;
}

/** True if `text` is valid TOML with the values in `raw` and no others. */
function hasOnly(text: string, raw: Record<string, unknown>): boolean {
	try {
		// smol-toml's tables have no prototype, so compare plain copies.
		return isDeepStrictEqual({ ...parse(text) }, { ...raw });
	} catch {
		return false;
	}
}

export interface ConfigUpdate {
	contents: string;
	/** The keys whose values change, in the order given. Empty when nothing changes. */
	changed: string[];
}

/** A TOML value on one line, with an optional comment after it. */
const ONE_LINE_VALUE =
	/^(\s*[A-Za-z0-9_-]+\s*=\s*)("(?:[^"\\]|\\.)*"|'[^']*'|\[[^[\]]*\]|[^\s#"'[]+)(\s*(?:#.*)?)$/;

/**
 * Replaces the setting that starts on line `at`. Settings end at line `end`.
 * Returns where they end now.
 */
function replaceSetting(
	lines: string[],
	at: number,
	end: number,
	written: string,
): number {
	const match = ONE_LINE_VALUE.exec(lines[at] ?? "");
	if (match) {
		const [, , , comment = ""] = match;
		lines[at] = `${written}${comment}`;
		return end;
	}
	// The value can span lines, so replace all of them.
	let next = at + 1;
	while (next < end && !isToml(lines.slice(at, next))) next++;
	lines.splice(at, next - at, written);
	return end - (next - at - 1);
}

/** Adds a line after the last setting. Settings end at line `end`. Returns where they end now. */
function addSetting(lines: string[], end: number, written: string): number {
	const last = lines
		.slice(0, end)
		.findLastIndex((line) => /^\s*[A-Za-z0-9_"'-]+\s*=/.test(line));
	let at = last === -1 ? firstGap(lines, end) : last + 1;
	// The last setting's value can span lines, so go on to where it ends.
	while (at < end && !isToml(lines.slice(0, at))) at++;
	lines.splice(at, 0, written);
	return end + 1;
}

/**
 * `text` with each of `values` saved by changing only its own lines, or adding
 * a line after the last top-level setting. Every other line, comments
 * included, stays as it is. Undefined when a setting can't be changed on its
 * own, such as when another value has its name in it, so the caller rewrites
 * the file.
 */
function editInPlace(
	text: string,
	raw: Record<string, unknown>,
	values: Record<string, unknown>,
): string | undefined {
	const eol = text.includes("\r\n") ? "\r\n" : "\n";
	const lines = text.split(/\r?\n/);
	if (lines.at(-1) === "") lines.pop();
	// Settings are top level: before the first [table] or [[array of tables]].
	let end = lines.findIndex((line) => /^\s*\[/.test(line));
	if (end === -1) end = lines.length;

	for (const [key, value] of Object.entries(values)) {
		const written = stringify({ [key]: value }).trim();
		const startsSetting = new RegExp(`^\\s*${key}\\s*=`);
		const at = lines
			.slice(0, end)
			.findIndex((line) => startsSetting.test(line));
		if (at === -1) end = addSetting(lines, end, written);
		else end = replaceSetting(lines, at, end, written);
	}

	const edited = `${lines.join(eol)}${eol}`;
	// Use the edit only if it has the same settings as a full rewrite.
	if (!hasOnly(edited, { ...raw, ...values })) return undefined;
	return edited;
}

/** True if these lines are valid TOML on their own, so no value is left open. */
function isToml(lines: string[]): boolean {
	try {
		parse(lines.join("\n"));
		return true;
	} catch {
		return false;
	}
}

/** Where a first setting goes before line `end`: after any comments at the top, before blank lines. */
function firstGap(lines: string[], end: number): number {
	let at = 0;
	while (at < end && /^\s*#/.test(lines[at] ?? "")) at++;
	return at;
}

/**
 * The file's contents with `values` saved in it. An existing file keeps its
 * comments and layout: only the lines for changed settings change. A comment
 * inside a value that spans lines goes when that value changes.
 */
export function updateConfig(
	config: ProjectConfig,
	settings: Settings,
): ConfigUpdate {
	const values = Object.fromEntries(
		Object.entries(settings).filter(([, value]) => value !== undefined),
	);
	const changed = Object.entries(values)
		.filter(
			([key, value]) =>
				JSON.stringify(config.raw[key]) !== JSON.stringify(value),
		)
		.map(([key]) => key);
	if (config.text !== undefined) {
		// Leave the file exactly as it is when no value changes.
		if (changed.length === 0) return { contents: config.text, changed };
		const updates = Object.fromEntries(
			changed.map((key) => [key, values[key]]),
		);
		const edited = editInPlace(config.text, config.raw, updates);
		if (edited !== undefined) return { contents: edited, changed };
	}
	const contents = HEADER + stringify({ ...config.raw, ...values });
	return { contents, changed };
}
