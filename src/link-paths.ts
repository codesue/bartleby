// A file's path, and the same path in a link. Some characters can't be in a link
// as they are, so a link to "C# notes.md" is C%23%20notes.md.
import path from "node:path";

/** The path that a link names. A link that isn't valid stays as it is, so there's no file for it. */
export function linkToPath(link: string): string {
	try {
		return decodeURIComponent(link);
	} catch {
		return link;
	}
}

/**
 * The file that a link in the Markdown file at `from` leads to, both as absolute
 * paths, and the link's # part, if it has one. Undefined for a link to another
 * site, the top of this one, or a heading on the same page.
 */
export function linkedFile(
	from: string,
	url: string,
): { file: string; hash: string } | undefined {
	if (/^([a-z][a-z\d+.-]*:|[/#])/i.test(url)) return undefined;
	const [, link = "", hash = ""] = /^([^#]*)(#.*)?$/.exec(url) ?? [];
	return { file: path.resolve(path.dirname(from), linkToPath(link)), hash };
}

/** A path, with / between its parts, as it goes in a link. */
export function pathToLink(file: string): string {
	return file.split("/").map(encodeURIComponent).join("/");
}
