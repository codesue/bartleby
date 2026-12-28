// Where the links in the project page and the docs go. In Markdown, a link leads
// to a file in the project, so it works on GitHub too. On the site, it leads to
// that file's page or copy, or else to the file on GitHub.
import path from "node:path";
import { exists, readBytes } from "../../files.js";
import { fileLink } from "../../github.js";
import { linkToPath, pathToLink } from "../../link-paths.js";
import { errors } from "../../messages.js";
import { isInside, type Plan } from "../../plan.js";

/** The docs' directory in _site/, whatever it's called in the project. */
export const DOCS_OUT = "docs/";

/** What `build site` is building, for the links in it. */
export interface Site {
	plan: Plan;
	/** _site/, as an absolute path. */
	out: string;
	/**
	 * Where each file goes in _site/, by the file's absolute path. A page is a
	 * directory, such as docs/install/, and the project page is "".
	 */
	places: Map<string, string>;
	/** The docs directory's absolute path, or undefined if the project has no docs. */
	docs: string | undefined;
	repository: string;
}

/** The link from the page at `from` to `to`, both as they are in `places`. */
export function linkBetween(from: string, to: string): string {
	const link = path.posix.relative(`/${from}`, `/${to}`);
	const isPage = to === "" || to.endsWith("/");
	return pathToLink(isPage ? `${link || "."}/` : link);
}

/**
 * Where a link or image in the Markdown file at `from`, an absolute path, goes
 * on the site. The site gets a copy of an image in the docs directory when a
 * page uses it. A link to a file that doesn't exist is an error.
 */
export async function siteLink(
	{ plan, out, places, docs, repository }: Site,
	from: string,
	url: string,
	isImage: boolean,
): Promise<string> {
	// Another site, the top of this one, or a heading on this page.
	if (/^([a-z][a-z\d+.-]*:|[/#])/i.test(url)) return url;
	const [, link = "", hash = ""] = /^([^#]*)(#.*)?$/.exec(url) ?? [];
	const file = path.resolve(path.dirname(from), linkToPath(link));
	if (!(await exists(file))) throw errors.brokenLink(plan.display(from), url);

	if (isImage && docs && isInside(docs, file) && !places.has(file)) {
		const inDocs = path.relative(docs, file).split(path.sep).join("/");
		places.set(file, `${DOCS_OUT}${inDocs}`);
		plan.write(
			path.join(out, DOCS_OUT, inDocs),
			await readBytes(file, plan.display(file)),
		);
	}
	const place = places.get(file);
	if (place !== undefined)
		return linkBetween(places.get(from) ?? "", place) + hash;

	// Anything else is in the repository, but not on the site.
	const view = isImage ? "raw" : "blob";
	const onGitHub = fileLink(repository, plan.display(file), view);
	return `${onGitHub ?? repository}${hash}`;
}
