// Where the links in the project page and the docs go. In Markdown, a link leads
// to a file in the project, so it works on GitHub too. On the site, it leads to
// that file's page or copy, or else to the file on GitHub.
import path from "node:path";
import { exists } from "../../files.js";
import { fileLink } from "../../github.js";
import { linkToPath, pathToLink } from "../../link-paths.js";
import { displayPath, isInside } from "../../plan.js";
import type { PageLink } from "../../site.js";

/** The docs' directory in _site/, whatever it's called in the project. */
export const DOCS_OUT = "docs/";

/**
 * Bartleby's own directory in _site/, for the styles, fonts, scripts, and search
 * index. A project can't put files there, so what's in it can change.
 */
export const ASSETS_OUT = "_bartleby/";

/** A link to tell the reader about. Both files are as the reader sees them, such as docs/install.md. */
export interface FoundLink {
	/** The Markdown file with the link in it. */
	file: string;
	line: number;
	url: string;
	/** The file it goes to. */
	to: string;
}

/** The site that the links are on. siteLink adds to the last three as it goes. */
export interface Site {
	/** The project's directory, as an absolute path. */
	root: string;
	/**
	 * Where each file goes in _site/, by the file's absolute path. A page is a
	 * directory, such as docs/install/, and the project page is "".
	 */
	places: Map<string, string>;
	/** The docs directory's absolute path, or undefined if the project has no docs. */
	docs: string | undefined;
	repository: string;
	/** The images in the docs directory that a page uses, as in `places`. The site gets a copy of each. */
	images: Map<string, string>;
	/** The links to files that don't exist. */
	broken: FoundLink[];
	/** The links to Markdown files in the docs directory that aren't on the site. */
	notOnSite: FoundLink[];
}

/** The link from the page at `from` to `to`, both as they are in `places`. */
export function linkBetween(from: string, to: string): string {
	const link = path.posix.relative(`/${from}`, `/${to}`);
	const isPage = to === "" || to.endsWith("/");
	return pathToLink(isPage ? `${link || "."}/` : link);
}

/** Adds `link`, unless it's the same as the last one, as when a broken image links to itself. */
function add(links: FoundLink[], link: FoundLink): void {
	const last = links.at(-1);
	const isSame =
		last?.file === link.file &&
		last.line === link.line &&
		last.url === link.url;
	if (!isSame) links.push(link);
}

/**
 * Where a link or image in the Markdown file at `from`, an absolute path, goes
 * on the site. Notes each link to a file that doesn't exist, and each one to a
 * page in the docs directory that isn't on the site. Writes nothing, so
 * `bartleby check` can use it too.
 */
export async function siteLink(
	site: Site,
	from: string,
	{ url, line, isImage }: PageLink,
): Promise<string> {
	const { root, places, docs, repository } = site;
	// Another site, the top of this one, or a heading on this page.
	if (/^([a-z][a-z\d+.-]*:|[/#])/i.test(url)) return url;
	const [, link = "", hash = ""] = /^([^#]*)(#.*)?$/.exec(url) ?? [];
	const file = path.resolve(path.dirname(from), linkToPath(link));
	const to = displayPath(root, file);
	const found = { file: displayPath(root, from), line, url, to };
	if (!(await exists(file))) {
		add(site.broken, found);
		return url;
	}

	const inDocs = docs !== undefined && isInside(docs, file);
	if (isImage && inDocs && !places.has(file)) {
		const image = path.relative(docs, file).split(path.sep).join("/");
		places.set(file, `${DOCS_OUT}${image}`);
		site.images.set(file, `${DOCS_OUT}${image}`);
	}
	const place = places.get(file);
	if (place !== undefined)
		return linkBetween(places.get(from) ?? "", place) + hash;

	// Anything else is in the repository, but not on the site. For a page in the
	// docs, that may be a mistake.
	if (!isImage && inDocs && /\.md$/i.test(file)) add(site.notOnSite, found);
	const view = isImage ? "raw" : "blob";
	return `${fileLink(repository, to, view) ?? repository}${hash}`;
}
