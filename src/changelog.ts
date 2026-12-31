// Reads and edits CHANGELOG.md in Keep a Changelog format: what changed sits
// under ## Unreleased until a release moves it under its own version. A
// retired project ends with a ## Retired section at the top.
import path from "node:path";
import { readIfExists } from "./files.js";
import { errors } from "./messages.js";
import { formatVersion, parseVersion } from "./semver.js";
import { headings } from "./site.js";

export const CHANGELOG_FILE = "CHANGELOG.md";

export interface Changelog {
	text: string;
	lines: string[];
}

/** The project's CHANGELOG.md, or undefined if it has none. */
export async function readChangelog(
	root: string,
): Promise<Changelog | undefined> {
	const text = await readIfExists(
		path.join(root, CHANGELOG_FILE),
		CHANGELOG_FILE,
	);
	if (text === undefined) return undefined;
	return { text, lines: text.split(/\r?\n/) };
}

/** A ## section: the heading's line number and the lines under it, up to the next ## heading. */
interface Section {
	title: string;
	heading: number;
	end: number;
}

/**
 * The first word of a ## heading, which can be in brackets, as in
 * ## [0.1.0] - 2026-12-17. A version is written without a v, so ## v0.1.0
 * counts as 0.1.0.
 */
function sectionTitle(heading: string): string {
	const title = /^\[?([^\]\s]+)/.exec(heading)?.[1] ?? "";
	const version = parseVersion(title);
	return version ? formatVersion(version) : title;
}

/** Every ## section, in order. */
function sections({ text, lines }: Changelog): Section[] {
	// A line of text above --- is an h2 too, but not a section here.
	const found = headings(text, "h2").filter(({ start }) =>
		/^\s*##\s/.test(lines[start] ?? ""),
	);
	return found.map((heading, i) => ({
		title: sectionTitle(heading.text),
		heading: heading.start,
		end: found[i + 1]?.start ?? lines.length,
	}));
}

/** The first ## section whose title passes `matches`. */
function findSection(
	changelog: Changelog,
	matches: (title: string) => boolean,
): Section | undefined {
	return sections(changelog).find(({ title }) => matches(title));
}

/** A line that gives a link's address, such as [#12]: https://example.com/12. The group is its name. */
const LINK_ADDRESS = /^ {0,3}\[([^\]^][^\]]*)\]:\s*\S/;

/**
 * The section's text, without blank lines around it. Empty if it holds only
 * comments and ### headings. The addresses of links such as [#12] are usually at
 * the end of the changelog, so the ones that the text uses come after it.
 */
function sectionText({ lines }: Changelog, section: Section): string {
	const text = lines
		.slice(section.heading + 1, section.end)
		.filter((line) => !LINK_ADDRESS.test(line))
		.join("\n")
		.trim();
	const written = text
		.replace(/<!--[\s\S]*?-->/g, "")
		.replace(/^#{3,6}(\s.*)?$/gm, "")
		.trim();
	if (!written) return "";
	const addresses = lines.filter((line) => {
		const name = LINK_ADDRESS.exec(line)?.[1]?.toLowerCase();
		return name !== undefined && text.toLowerCase().includes(`[${name}]`);
	});
	if (addresses.length === 0) return text;
	return [text, "", ...addresses].join("\n");
}

const isUnreleased = (title: string) => title.toLowerCase() === "unreleased";

export function hasUnreleased(changelog: Changelog): boolean {
	return findSection(changelog, isUnreleased) !== undefined;
}

/** What's under ## Unreleased. Fails if there's no such section or it's empty. */
export function unreleased(changelog: Changelog): string {
	const section = findSection(changelog, isUnreleased);
	if (!section) throw errors.noUnreleased(CHANGELOG_FILE);
	const text = sectionText(changelog, section);
	if (!text) throw errors.emptyUnreleased(CHANGELOG_FILE);
	return text;
}

/** What's under a version's heading, such as ## 0.1.0 - 2026-12-17. Undefined if there's no such section. */
export function released(
	changelog: Changelog,
	version: string,
): string | undefined {
	const section = findSection(changelog, (title) => title === version);
	return section && sectionText(changelog, section);
}

/**
 * The changelog with what's under Unreleased moved under a new heading for
 * `version`, dated `date`. Unreleased stays, empty, above it.
 */
export function moveUnreleased(
	changelog: Changelog,
	version: string,
	date: string,
): string {
	const section = findSection(changelog, isUnreleased);
	if (!section) throw errors.noUnreleased(CHANGELOG_FILE);
	const newline = changelog.text.includes("\r\n") ? "\r\n" : "\n";
	const { lines } = changelog;
	return [
		...lines.slice(0, section.heading + 1),
		"",
		`## ${version} - ${date}`,
		...lines.slice(section.heading + 1),
	].join(newline);
}

const isRelease = (title: string) => parseVersion(title)?.stage === "release";

/** The newest release with its own heading, such as 0.1.0. Skips candidates and dev versions. */
export function latestRelease(changelog: Changelog): string | undefined {
	return findSection(changelog, isRelease)?.title;
}

/** Every release with its own heading, newest first. Skips candidates and dev versions. */
export function releases(changelog: Changelog): string[] {
	return sections(changelog)
		.map(({ title }) => title)
		.filter(isRelease);
}

/** True when ## Unreleased lists changes that were never released. */
export function listsUnreleased(changelog: Changelog): boolean {
	const section = findSection(changelog, isUnreleased);
	if (!section) return false;
	return sectionText(changelog, section) !== "";
}

/**
 * The changelog with `section`, such as ## Retired - 2026-12-23 and its text,
 * at the top. It takes the place of an empty Unreleased section. An
 * Unreleased section that lists changes stays, below it.
 */
export function addRetired(changelog: Changelog, section: string): string {
	const newline = changelog.text.includes("\r\n") ? "\r\n" : "\n";
	const { lines } = changelog;
	const added = [...section.trimEnd().split(/\r?\n/), ""];
	const unreleased = findSection(changelog, isUnreleased);
	if (unreleased && !sectionText(changelog, unreleased)) {
		return [
			...lines.slice(0, unreleased.heading),
			...added,
			...lines.slice(unreleased.end),
		].join(newline);
	}
	const at = unreleased?.heading ?? sections(changelog)[0]?.heading;
	if (at === undefined) {
		// No ## sections yet, so it goes at the end.
		const kept = [...lines];
		while (kept.length > 0 && kept.at(-1)?.trim() === "") kept.pop();
		return [...kept, "", ...added].join(newline);
	}
	return [...lines.slice(0, at), ...added, ...lines.slice(at)].join(newline);
}
