// bartleby.toml: a project's settings. Commands read their defaults from it
// and save the answers they're given, so nothing is asked twice.
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parse, stringify, TomlError } from "smol-toml";
import { readIfExists } from "./files.js";
import { errors } from "./messages.js";

export const CONFIG_FILE = "bartleby.toml";

const HEADER =
	"# Bartleby's settings for this project. Bartleby commands read their defaults from here.\n\n";

/** Settings stored as text. Other keys in the file are kept as they are. */
export type TextSetting =
	| "name"
	| "tagline"
	| "summary"
	| "author"
	| "author_website"
	| "author_blog"
	| "initial"
	| "accent"
	| "license"
	| "version"
	| "repository"
	| "page_url"
	| "docs_directory"
	| "styles_directory"
	| "icons_directory"
	| "retired_on"
	| "final_release"
	| "alternative"
	| "alternative_url";

/** Settings stored as a list of text. */
export type ListSetting = "registries" | "topics";

/** Settings that are true or false. */
export type BooleanSetting = "install_globally";

export type Settings = Partial<
	Record<TextSetting, string> &
		Record<ListSetting, string[]> &
		Record<BooleanSetting, boolean>
>;

/** The settings with a new name, by the name an earlier Bartleby gave them. */
const NEW_NAMES: Record<string, TextSetting> = { url: "page_url" };

/** A setting's old name, such as url, and what it's called now, such as page_url. */
export interface Rename {
	from: string;
	to: TextSetting;
}

export interface ProjectConfig {
	/** Everything in the file, including keys this version doesn't use. */
	raw: Record<string, unknown>;
	/** The file as it is on disk, or undefined if there is none. */
	text?: string;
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

/** The settings saved under an old name, leaving out any that's also saved under its new one. */
export function oldNames({ raw }: ProjectConfig): Rename[] {
	return Object.entries(NEW_NAMES)
		.filter(([from, to]) => typeof raw[from] === "string" && !(to in raw))
		.map(([from, to]) => ({ from, to }));
}

/**
 * The config with `renames` made in it. Only the name on each setting's line
 * changes, so the setting keeps its value, its comment, and its place.
 */
export function renameSettings(
	config: ProjectConfig,
	renames: Rename[],
): ProjectConfig {
	if (config.text === undefined || renames.length === 0) return config;
	const raw = { ...config.raw };
	let text = config.text;
	for (const { from, to } of renames) {
		raw[to] = raw[from];
		delete raw[from];
		text = text.replace(
			new RegExp(`^([ \\t]*)${from}(\\s*=)`, "m"),
			`$1${to}$2`,
		);
	}
	if (!saysOnly(text, raw)) text = HEADER + stringify(raw);
	return { raw, text };
}

/** True if `text` is valid TOML with the values in `raw` and no others. */
function saysOnly(text: string, raw: Record<string, unknown>): boolean {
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
	let tableAt = lines.findIndex((line) => /^\s*\[/.test(line));
	if (tableAt === -1) tableAt = lines.length;

	for (const [key, value] of Object.entries(values)) {
		const written = stringify({ [key]: value }).trim();
		const at = lines
			.slice(0, tableAt)
			.findIndex((line) => new RegExp(`^\\s*${key}\\s*=`).test(line));
		if (at !== -1) {
			const match = ONE_LINE_VALUE.exec(lines[at] ?? "");
			if (match) {
				const [, , , comment = ""] = match;
				lines[at] = `${written}${comment}`;
				continue;
			}
			// The value can span lines, so replace all of them.
			let end = at + 1;
			while (end < tableAt && !isToml(lines.slice(at, end))) end++;
			lines.splice(at, end - at, written);
			tableAt -= end - at - 1;
			continue;
		}
		let after = -1;
		for (let i = 0; i < tableAt; i++)
			if (/^\s*[A-Za-z0-9_"'-]+\s*=/.test(lines[i] ?? "")) after = i;
		let insertAt = after === -1 ? firstGap(lines, tableAt) : after + 1;
		// The last setting's value can span lines, so go on to where it ends.
		while (insertAt < tableAt && !isToml(lines.slice(0, insertAt))) insertAt++;
		lines.splice(insertAt, 0, written);
		tableAt++;
	}

	const edited = `${lines.join(eol)}${eol}`;
	// Check the edit says what a full rewrite would, or don't use it.
	if (!saysOnly(edited, { ...raw, ...values })) return undefined;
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
