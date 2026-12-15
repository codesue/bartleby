// .bartleby.toml: a project's settings. Commands read their defaults from it
// and save the answers they're given, so nothing is asked twice.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse, stringify, TomlError } from "smol-toml";
import { describeFsError, errors } from "./messages.js";

export const CONFIG_FILE = ".bartleby.toml";

const HEADER =
	"# Bartleby's settings for this project. Bartleby commands read their defaults from here.\n\n";

/** Settings stored as text. Other keys in the file are kept as they are. */
export type TextSetting = "name" | "tagline" | "summary" | "initial" | "accent";

export interface ProjectConfig {
	/** Everything in the file, including keys this version doesn't use. */
	raw: Record<string, unknown>;
	/** The file as it is on disk, or undefined if there is none. */
	text?: string;
}

export async function readProjectConfig(cwd: string): Promise<ProjectConfig> {
	let text: string;
	try {
		text = await readFile(path.join(cwd, CONFIG_FILE), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return { raw: {} };
		throw errors.cannotReadConfig(CONFIG_FILE, describeFsError(error, "read"));
	}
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

export interface ConfigUpdate {
	contents: string;
	/** The keys whose values change, in the order given. Empty when nothing changes. */
	changed: string[];
}

/** The file's contents with `values` saved in it. */
export function updateConfig(
	config: ProjectConfig,
	values: Partial<Record<TextSetting, string>>,
): ConfigUpdate {
	const changed = Object.entries(values)
		.filter(([key, value]) => config.raw[key] !== value)
		.map(([key]) => key);
	// Leave the file exactly as it is, comments and all, when no value changes.
	if (changed.length === 0 && config.text !== undefined)
		return { contents: config.text, changed };
	const contents = HEADER + stringify({ ...config.raw, ...values });
	return { contents, changed };
}
