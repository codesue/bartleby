// Reads and edits CHANGELOG.md in Keep a Changelog format: what changed sits
// under ## Unreleased until a release moves it under its own version. A
// retired project ends with a ## Retired section at the top.
import path from "node:path";
import { readIfExists } from "./files.js";
import { errors } from "./messages.js";
import { parseVersion } from "./semver.js";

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

/** The first ## section whose title passes `matches`. Titles may be in brackets, as in ## [0.1.0] - 2026-12-17. */
function findSection(
	changelog: Changelog,
	matches: (title: string) => boolean,
): Section | undefined {
	const { lines } = changelog;
	for (let heading = 0; heading < lines.length; heading++) {
		const title = /^##\s+\[?([^\]\s]+)\]?/.exec(lines[heading] ?? "")?.[1];
		if (title === undefined || !matches(title)) continue;
		let end = heading + 1;
		while (end < lines.length && !/^##\s/.test(lines[end] ?? "")) end++;
		return { title, heading, end };
	}
	return undefined;
}

/** The section's text, without blank lines around it. Empty if it holds only comments. */
function sectionText(changelog: Changelog, section: Section): string {
	const text = changelog.lines
		.slice(section.heading + 1, section.end)
		.join("\n")
		.trim();
	const withoutComments = text.replace(/<!--[\s\S]*?-->/g, "").trim();
	return withoutComments ? text : "";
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
	const found: string[] = [];
	for (const line of changelog.lines) {
		const title = /^##\s+\[?([^\]\s]+)\]?/.exec(line)?.[1];
		if (title !== undefined && isRelease(title)) found.push(title);
	}
	return found;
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
	let at = unreleased?.heading;
	if (at === undefined) at = lines.findIndex((line) => /^##\s/.test(line));
	if (at === -1) {
		// No ## sections yet, so it goes at the end.
		const kept = [...lines];
		while (kept.length > 0 && kept.at(-1)?.trim() === "") kept.pop();
		return [...kept, "", ...added].join(newline);
	}
	return [...lines.slice(0, at), ...added, ...lines.slice(at)].join(newline);
}
