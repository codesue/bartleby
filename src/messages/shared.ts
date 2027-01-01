import type { FoundLink } from "../commands/build/links.js";

export const tagline = "A copy clerk for your projects.";

/** The longest tagline to suggest, in characters. The social preview has room for a few more. */
export const TAGLINE_LENGTH = 100;

export const REPOSITORY = "https://github.com/codesue/bartleby";
/** Bartleby's docs site. A guide's address there is its file name, without .md. */
const DOCS_SITE = "https://codesue.github.io/bartleby/docs";
export const PAGES_GUIDE = `${DOCS_SITE}/github-pages/`;
export const DOCS_GUIDE = `${DOCS_SITE}/docs-site/`;
export const PUBLISHING_GUIDE = `${DOCS_SITE}/publishing/`;
export const PUBLIC_GUIDE = `${DOCS_SITE}/going-public/`;
export const LOCKING_GUIDE = `${DOCS_SITE}/locking-actions/`;
export const SETTINGS_GUIDE = `${DOCS_SITE}/settings/`;
export const SOCIAL_PREVIEW_GUIDE = `${DOCS_SITE}/identity/#the-social-preview`;
/** On GitHub, because the guides in docs/dev/ aren't on the docs site. */
export const OTHER_HOSTS_GUIDE = `${REPOSITORY}/blob/main/docs/dev/other-hosts.md`;

/** In update's help, and after it changes a project. */
export const freshCopy =
	"To get fresh copies of Bartleby's files, add them again with --force, as in bartleby add github --force. This discards your edits to them.";

/** How a file Bartleby would replace differs from what it would write. */
export type Change = { added: number; removed: number } | "binary";

/** "adds 3 lines and removes 12 lines", or "changes its contents" for binary files. */
export function describeChange(change: Change): string {
	if (change === "binary") return "changes its contents";
	const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;
	const parts = [];
	if (change.added) parts.push(`adds ${lines(change.added)}`);
	if (change.removed) parts.push(`removes ${lines(change.removed)}`);
	// Only line endings or a final newline differ.
	return parts.join(" and ") || "changes only whitespace at line ends";
}

/** "name", "name and tagline", "name, tagline, and author", or with "or". */
export function listWords(
	words: string[],
	joiner: "and" | "or" = "and",
): string {
	if (words.length <= 1) return words.join("");
	if (words.length === 2) return `${words[0]} ${joiner} ${words[1]}`;
	return `${words.slice(0, -1).join(", ")}, ${joiner} ${words.at(-1)}`;
}

/** `ratio` is rounded down, so 4.46 reads as 4.4 and never as 4.5. */
export const contrastProblem = (
	color: string,
	ratio: number,
	minimum: number,
) =>
	`the letter's contrast with ${color} is ${(Math.floor(ratio * 10) / 10).toFixed(1)}:1, below ${minimum}:1, so it might be hard to read`;

/** Each link on a line of its own, such as "  docs/feeds.md, line 7: setup.md#mac". */
export const linkLines = (links: FoundLink[]) =>
	links.map(({ file, line, url }) => `  ${file}, line ${line}: ${url}`);

/** What GitHub accepts as a topic. */
export const topicRule =
	"Use up to 50 characters: the letters a to z, numbers, and hyphens, but no hyphen at the start.";

/** What every setting for an address takes. */
export const webAddress =
	"a full web address that starts with https:// or http://";

/** What GitHub allows in the names in a repository's address. */
export const githubNameRule =
	"names on GitHub have only letters, numbers, hyphens, underscores, and periods";
