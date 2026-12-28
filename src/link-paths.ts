// A file's path, and the same path in a link. Some characters can't be in a link
// as they are, so a link to "C# notes.md" is C%23%20notes.md.

/** The path that a link names. A link that isn't valid stays as it is, so there's no file for it. */
export function linkToPath(link: string): string {
	try {
		return decodeURIComponent(link);
	} catch {
		return link;
	}
}

/** A path, with / between its parts, as it goes in a link. */
export function pathToLink(file: string): string {
	return file.split("/").map(encodeURIComponent).join("/");
}
