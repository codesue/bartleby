// The links in text that Bartleby copies from CHANGELOG.md. There, a link such as
// docs/settings.md works, but it leads nowhere in release notes, a post, or a
// newsletter. So each one becomes the file's full address on GitHub.
import path from "node:path";
import { CHANGELOG_FILE } from "./changelog.js";
import type { Context } from "./context.js";
import { existsOnGitHub } from "./files.js";
import { fileLink } from "./github.js";
import { linkedFile } from "./link-paths.js";
import { type LinkPlace, warnings } from "./messages.js";
import { displayPath, isInside } from "./plan.js";

export interface FullLinks {
	/** The text, with full addresses. */
	text: string;
	/** The links to files that don't exist, as the changelog has them. */
	broken: string[];
	/** The other links that still need a full address, as the changelog has them. */
	unchanged: string[];
}

/** An address with a scheme, such as https: or mailto:, or one that starts with a host. */
const FULL_ADDRESS = /^([a-z][a-z\d+.-]*:|\/\/)/i;

const COMMENT = /<!--[\s\S]*?-->/;

/**
 * Inline code, or a fenced block of it. Code ends with as many backticks as it
 * starts with, so the lookarounds check that there isn't one more on either side.
 */
const CODE = /(?<!`)(?<ticks>`+)(?!`)[\s\S]*?(?<!`)\k<ticks>(?!`)/;

/**
 * The end of a link, from its ] to the end of its address, as in
 * ](docs/settings.md. For an image, it starts at the image's ! instead. An
 * address with spaces in it is in angle brackets.
 */
const LINK = /(?<image>!\[[^\]]*)?\]\((?<address><[^>]*>|[^)\s]+)/;

/**
 * Finds each link, and skips the ones in comments and fenced or inline code.
 *
 * Limits:
 * - It changes links in indented code.
 * - It misses links such as [Settings][settings], so they get no warning.
 */
const PARTS = new RegExp(
	[COMMENT, CODE, LINK].map(({ source }) => source).join("|"),
	"g",
);

/**
 * `text`, which is from the changelog in `root`, with full addresses for its
 * links to files. They lead to the files at `ref`, a tag or branch. Links in
 * code aren't links, so they stay as they are, and so does HTML.
 */
export async function withFullLinks(
	text: string,
	root: string,
	repository: string,
	ref: string,
): Promise<FullLinks> {
	const broken = new Set<string>();
	const unchanged = new Set<string>();
	let changed = "";
	let copied = 0;
	for (const match of text.matchAll(PARTS)) {
		const { image, address } = match.groups ?? {};
		if (address === undefined) continue;
		const url = address.replace(/^<|>$/g, "");
		if (FULL_ADDRESS.test(url)) continue;
		const linked = linkedFile(path.join(root, CHANGELOG_FILE), url);
		if (linked && !(await existsOnGitHub(root, linked.file))) {
			broken.add(url);
			continue;
		}
		let full: string | undefined;
		if (linked && isInside(root, linked.file)) {
			const file = displayPath(root, linked.file);
			full = fileLink(repository, file, image ? "raw" : "blob", ref);
		}
		if (!linked || !full) {
			unchanged.add(url);
			continue;
		}
		// A parenthesis could end the link early.
		full = `${full}${linked.hash}`
			.replaceAll("(", "%28")
			.replaceAll(")", "%29");
		const end = match.index + match[0].length;
		changed += text.slice(copied, end - address.length) + full;
		copied = end;
	}
	return {
		text: changed + text.slice(copied),
		broken: [...broken],
		unchanged: [...unchanged],
	};
}

/**
 * Warns about the links in `file` that Bartleby couldn't change. A dry run
 * doesn't write the file, so the advice is about the changelog.
 */
export function warnLinks(
	{ broken, unchanged }: FullLinks,
	file: string,
	place: LinkPlace,
	dryRun: boolean,
	ctx: Context,
): void {
	const shown = dryRun ? CHANGELOG_FILE : file;
	if (broken.length > 0)
		ctx.stderr.write(
			`${warnings.brokenLinks(shown, broken, CHANGELOG_FILE)}\n`,
		);
	if (unchanged.length > 0)
		ctx.stderr.write(`${warnings.relativeLinks(shown, unchanged, place)}\n`);
}
