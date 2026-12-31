import type { NamedWarning, WarningName } from "../ignored.js";
import {
	contrastProblem,
	listWords,
	SETTINGS_GUIDE,
	TAGLINE_LENGTH,
} from "./shared.js";

/**
 * A warning that a project can ignore, with its name at the end of the first
 * line, as in "... [low-contrast]".
 */
export function withName({ name, text }: NamedWarning): string {
	const [first, ...rest] = text.split("\n");
	return [`${first} [${name}]`, ...rest].join("\n");
}

/** How many warnings a command left out, because bartleby.toml ignores them. */
export function ignoredCount(counts: [name: WarningName, count: number][]) {
	const total = counts.reduce((sum, [, count]) => sum + count, 0);
	const lead = `Ignored ${total} ${total === 1 ? "warning" : "warnings"}`;
	const [first, ...rest] = counts;
	if (first && rest.length === 0) return `${lead}: ${first[0]}`;
	return `${lead}: ${counts.map(([name, count]) => `${count} ${name}`).join(", ")}`;
}

/** What to do about a tagline that's too long for the social preview. */
export const taglineFixes = {
	/** In a dry run, before anything is written. */
	dryRun: `Use one with ${TAGLINE_LENGTH} characters or fewer.`,
	/** After a command that saves the tagline in `file`. The README might have it too. */
	setting: (file: string) =>
		`Shorten it to ${TAGLINE_LENGTH} characters or fewer in ${file}, and anywhere else you use it.`,
	/** After add social-preview, which saves the tagline in `file`. */
	replacePicture: (file: string) =>
		`Shorten it to ${TAGLINE_LENGTH} characters or fewer in ${file}, then run bartleby add social-preview --force.`,
	/** After build site, which takes the tagline from `file`. */
	rebuild: (file: string) =>
		`Shorten it to ${TAGLINE_LENGTH} characters or fewer in ${file}, then run bartleby build site again.`,
} as const;

/** What to do about an accent that makes the letter hard to read. */
export const contrastFixes = {
	/** In a dry run, before anything is written. */
	flag: "Pick a lighter --accent for a clearer icon.",
	/** After add icon. `command` runs it again with another accent. */
	replaceIcons: (command: string) =>
		`For a clearer icon, pick a lighter accent and replace these icons, as in ${command}.`,
	/** After a command that saves the accent and draws no icon. */
	setting: (file: string) =>
		`For a clearer icon, pick a lighter accent in ${file}, such as accent = "moss".`,
	/** After build site, which takes the accent from `file`. */
	rebuild: (file: string) =>
		`For a clearer icon, pick a lighter accent in ${file}, such as accent = "moss", then run bartleby build site again.`,
} as const;

/**
 * What to do about files with an old value. `one` is true for a single file.
 * Outside a terminal, update skips a file that differs unless it has --force.
 */
const leftBehindFixes = {
	byHand: (one: boolean) => `change ${one ? "it" : "them"} by hand`,
	update: (_one: boolean, inTerminal: boolean) =>
		inTerminal
			? "run bartleby update"
			: "run bartleby update --dry-run --force to see the changes, then run it without --dry-run to make them",
	icon: () => "run bartleby add icon --force",
	socialPreview: () => "run bartleby add social-preview --force",
	/** The project doesn't need them anymore. */
	delete: (one: boolean) => `delete ${one ? "it" : "them"}`,
} as const;

export type LeftBehindFix = keyof typeof leftBehindFixes;

/** Where a link copied from the changelog doesn't work. */
const linkPlaces = {
	release: "on a release page",
	post: "in a post",
	newsletter: "in a newsletter",
} as const;

export type LinkPlace = keyof typeof linkPlaces;

/**
 * Printed to stderr. Bartleby still writes the files, so the advice has to
 * work after they're written, except in a dry run.
 */
export const warnings = {
	/** `fix` is one of contrastFixes. */
	lowContrast: (color: string, ratio: number, minimum: number, fix: string) =>
		`Warning: ${contrastProblem(color, ratio, minimum)}. ${fix}`,
	/** `file` is the social preview, and `fix` is one of taglineFixes. */
	longTagline: (length: number, file: string, fix: string) =>
		`Warning: the tagline is ${length} characters, so ${file} cuts it short. ${fix}`,
	/** `length` and `limit` are counts of characters. */
	longDescription: (file: string, length: number, limit: number) =>
		`Warning: the description in ${file} is ${length} characters, over ${limit}, so search results and link previews might cut it off.`,
	/** `length` and `limit` are counts of characters. */
	longMicroblog: (file: string, length: number, limit: number) =>
		`Warning: ${file} is ${length} characters, over Bluesky's limit of ${limit}. Shorten it before you post it.`,
	/**
	 * `links` in `file` were copied from `changelog`, and their files don't
	 * exist. In a dry run, both are the changelog.
	 */
	brokenLinks: (file: string, links: string[], changelog: string) => {
		const one = links.length === 1;
		const where =
			file === changelog ? `in ${file}` : `there and in ${changelog}`;
		return `Warning: ${file} links to ${listWords(links)}, and ${one ? "there's no such file" : "there are no such files"}. Fix the ${one ? "link" : "links"} ${where}.`;
	},
	/** `links` in `file` still need a full address. */
	relativeLinks: (file: string, links: string[], place: LinkPlace) =>
		`Warning: ${file} links to ${listWords(links)}, which won't work ${linkPlaces[place]}. Change ${links.length === 1 ? "it to a full address" : "them to full addresses"}.`,
	/** `files` are the ones that a command leaves with an old value of `settings`, by what to do about them. */
	leftBehind: (
		settings: string[],
		files: Map<LeftBehindFix, string[]>,
		dryRun: boolean,
		inTerminal: boolean,
	) => {
		const one = [...files.values()].flat().length === 1;
		const lead = `Warning: ${one ? "this file" : "these files"} ${dryRun ? "would" : "might"} still have the old ${listWords(settings, "or")}:`;
		const lines = [...files].map(
			([fix, names]) =>
				`  ${listWords(names)}: ${leftBehindFixes[fix](names.length === 1, inTerminal)}`,
		);
		return [lead, ...lines].join("\n");
	},
	/** `lines` are the ones in .gitignore that ignore site/, such as /site. */
	pageIgnored: (lines: string[]) =>
		`Warning: .gitignore ignores site/ with the ${lines.length === 1 ? "line" : "lines"} ${listWords(lines)}, so git leaves out site/index.md, and the site can't be built from the repository. Remove ${lines.length === 1 ? "that line" : "those lines"}. If another tool, such as MkDocs, builds into site/, set it to build into a different directory first.`,
	/** Another workflow publishes to `registries`, such as npm and PyPI, as publish.yml does. */
	otherPublisher: (workflow: string, registries: string[], ours: string) =>
		`Warning: ${workflow} publishes to ${listWords(registries)}, and so does ${ours}, so two workflows would try to publish each release. Delete one of them.`,
	/**
	 * `unlicensed` are the files that show the project has no license, and `id` is
	 * what --license takes, if Bartleby has the license's text. `rerun`
	 * replaces those files, and is left out in a dry run.
	 */
	noLicenseFile: (
		file: string,
		name: string,
		unlicensed: string[],
		id: string | undefined,
		rerun: string | undefined,
	) => {
		const problem = `Warning: the license in ${file} is ${name}, but there's no license file, so this project`;
		if (rerun === undefined)
			return `${problem} would have no license in ${listWords(unlicensed)}. ${id ? `Pass --license ${id} to add one` : "Add a license file first"}, or remove the license from ${file}.`;
		return `${problem} has no license in ${listWords(unlicensed)}. ${id ? "To add one," : "Add a license file, then"} run ${rerun}, which replaces files without asking. If the project has no license, remove it from ${file}.`;
	},
	/**
	 * Files Bartleby might replace, in a directory that isn't in a git repository.
	 * `replacingNow` is true with --force, when there's no chance to commit first.
	 */
	noRepository: (files: string[], replacingNow: boolean) =>
		`Warning: this directory isn't in a git repository, so you can't undo replacing ${listWords(files)}.${replacingNow ? "" : " Run git init and commit your files first."}`,
	/** Files Bartleby might replace that changed since their last commit. */
	uncommittedChanges: (files: string[], replacingNow: boolean) =>
		`Warning: ${listWords(files)} ${files.length === 1 ? "has" : "have"} changes that aren't committed, so you can't undo replacing ${files.length === 1 ? "it" : "them"}.${replacingNow ? "" : " Commit the changes first."}`,
	/** Files Bartleby might replace that have never been committed. */
	neverCommitted: (files: string[], replacingNow: boolean) =>
		`Warning: ${listWords(files)} ${files.length === 1 ? "isn't" : "aren't"} committed, so you can't undo replacing ${files.length === 1 ? "it" : "them"}.${replacingNow ? "" : ` Commit ${files.length === 1 ? "it" : "them"} first.`}`,
	/**
	 * CHANGELOG.md lists changes under Unreleased when retire adds its Retired
	 * section. `retired` is false in a dry run, when there's nothing to undo.
	 */
	unreleasedKept: (file: string, retired: boolean) =>
		`Warning: ${file} lists changes under Unreleased that were never released. They stay there, below the Retired section. To release them first, ${retired ? "undo what bartleby retire changed, then run bartleby release and bartleby retire again" : "run bartleby release, then bartleby retire"}.`,
	/** Characters in the name, tagline, or address that the bundled Charter font doesn't have. */
	charactersLeftOut: (file: string, characters: string[]) =>
		`Warning: the bundled Charter font doesn't have ${listWords(characters)}, so ${file} leaves ${characters.length === 1 ? "it" : "them"} out.`,
	/** Sections of the page, `file`, with a heading and nothing under it. */
	emptySections: (file: string, sections: string[]) =>
		`Warning: ${file} has nothing under ${listWords(sections, "or")}, so the page leaves ${sections.length === 1 ? "it" : "them"} out. Write something there, then run bartleby build site again.`,
	/** A link in site/ to a directory, or to something that isn't there. */
	linkLeftOut: (link: string) =>
		`Warning: the page leaves out ${link}, because it's a link that doesn't lead to a file. To include what it leads to, put a copy in site/ instead.`,
	/** An item in ignored_warnings that Bartleby can't use. `similar` is what it was probably meant to be. */
	cannotIgnore: (file: string, item: string, similar: string | undefined) =>
		`Warning: ignored_warnings in ${file} has ${item ? item : "an empty item"}, which isn't a warning you can ignore. ${similar ? `Did you mean ${similar}?` : `To see the ones you can, go to ${SETTINGS_GUIDE}#ignore-a-warning`}`,
	/** Files in _site/ that build site didn't write, or wouldn't in a dry run. */
	notInBuild: (files: string[]) => {
		const one = files.length === 1;
		const lead = one
			? "Warning: this file isn't part of this build, so it might be left from an earlier one. Bartleby never deletes a file, so if you don't need it, delete it yourself:"
			: "Warning: these files aren't part of this build, so they might be left from an earlier one. Bartleby never deletes a file, so if you don't need them, delete them yourself:";
		return [lead, ...files.map((file) => `  ${file}`)].join("\n");
	},
} as const;
