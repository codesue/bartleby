// The warnings that a project can ignore, with ignored_warnings in
// bartleby.toml. Each one is about something people do on purpose, such as
// leaving a page out of the docs. build site and check both use the list.
import path from "node:path";
import { CONFIG_FILE, listSetting, type ProjectConfig } from "./config.js";
import type { Context } from "./context.js";
import { ignoredCount, warnings } from "./messages.js";

/** The ones about a file, which a project can ignore for only one file or directory. */
export const FILE_WARNINGS = [
	"author-mismatch",
	"docs-not-listed",
	"file-diverged",
	"license-mismatch",
	"missing-section",
	"name-mismatch",
	"no-version-range",
	"not-compared",
	"renamed-section",
	"tagline-mismatch",
	"topics-mismatch",
	"unused-fonts",
] as const;

/** The ones about the icon and social preview, which come from settings. */
export const SITE_WARNINGS = [
	"long-tagline",
	"low-contrast",
	"missing-characters",
] as const;

export type FileWarningName = (typeof FILE_WARNINGS)[number];
export type SiteWarningName = (typeof SITE_WARNINGS)[number];
export type WarningName = FileWarningName | SiteWarningName;

/** A warning about `file`, as the reader sees it, such as docs/install.md. */
export interface FileWarning {
	name: FileWarningName;
	file: string;
	text: string;
}

/** A warning that a project can ignore. `text` is the message without its name. */
export type NamedWarning =
	FileWarning | { name: SiteWarningName; text: string };

/** What ignored_warnings says to ignore. Without `path`, it's every warning with that name. */
interface Entry {
	name: WarningName;
	path?: string;
}

/** An item in ignored_warnings, such as docs-not-listed:docs/dev/, or undefined if Bartleby can't use it. */
function parseEntry(item: string): Entry | undefined {
	const fileName = FILE_WARNINGS.find((name) => item.startsWith(`${name}:`));
	if (fileName) {
		const written = item.slice(fileName.length + 1).trim();
		if (!written) return undefined;
		// docs/dev, docs/dev/, and ./docs/dev are the same directory.
		const normal = path.posix.normalize(written).replace(/\/$/, "");
		return { name: fileName, path: normal };
	}
	const name = [...FILE_WARNINGS, ...SITE_WARNINGS].find(
		(known) => known === item,
	);
	return name && { name };
}

/** How many letters to add, remove, or change to turn `a` into `b`. */
function editDistance(a: string, b: string): number {
	let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		for (let j = 1; j <= b.length; j++) {
			const change = a[i - 1] === b[j - 1] ? 0 : 1;
			row.push(
				Math.min(
					(row[j - 1] ?? 0) + 1,
					(previous[j] ?? 0) + 1,
					(previous[j - 1] ?? 0) + change,
				),
			);
		}
		previous = row;
	}
	return previous[b.length] ?? 0;
}

/** The entry someone probably meant by one that Bartleby can't use, or undefined if none is close. */
function similarEntry(item: string): string | undefined {
	const [typed = "", ...rest] = item.split(":");
	let closest: WarningName | undefined;
	// Enough for two typos, or two letters that traded places.
	let distance = 3;
	for (const name of [...FILE_WARNINGS, ...SITE_WARNINGS]) {
		const found = editDistance(typed.trim().toLowerCase(), name);
		if (found >= distance) continue;
		closest = name;
		distance = found;
	}
	if (closest === undefined) return undefined;
	const written = rest.join(":").trim();
	const suggestion = written ? `${closest}:${written}` : closest;
	return parseEntry(suggestion) ? suggestion : closest;
}

function matches({ name, path: where }: Entry, warning: NamedWarning): boolean {
	if (name !== warning.name) return false;
	if (where === undefined) return true;
	if (!("file" in warning)) return false;
	return warning.file === where || warning.file.startsWith(`${where}/`);
}

/** The warnings a project ignores, and how many of each a command has left out. */
export class IgnoredWarnings {
	private readonly counts = new Map<WarningName, number>();

	constructor(private readonly entries: Entry[]) {}

	/** The warnings in `found` to show. Counts the others. */
	keep<T extends NamedWarning>(found: T[]): T[] {
		const kept: T[] = [];
		for (const warning of found) {
			if (this.entries.some((entry) => matches(entry, warning)))
				this.counts.set(warning.name, (this.counts.get(warning.name) ?? 0) + 1);
			else kept.push(warning);
		}
		return kept;
	}

	/** A line that says how many warnings were left out, or undefined if none were. */
	summary(): string | undefined {
		if (this.counts.size === 0) return undefined;
		return ignoredCount([...this.counts]);
	}
}

/**
 * The warnings that bartleby.toml says to ignore. Warns about each item that
 * Bartleby can't use, but goes on, because the item hides nothing. It can also
 * be a name that only a later Bartleby has.
 */
export function readIgnored(
	config: ProjectConfig,
	ctx: Context,
): IgnoredWarnings {
	const entries: Entry[] = [];
	for (const item of listSetting(config, "ignored_warnings") ?? []) {
		const entry = parseEntry(item.trim());
		if (entry) {
			entries.push(entry);
			continue;
		}
		ctx.stderr.write(
			`${warnings.cannotIgnore(CONFIG_FILE, item, similarEntry(item))}\n`,
		);
	}
	return new IgnoredWarnings(entries);
}
