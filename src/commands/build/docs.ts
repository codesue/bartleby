import { readdir } from "node:fs/promises";
import path from "node:path";
import { type ProjectConfig, textSetting } from "../../config.js";
import type { Context } from "../../context.js";
import {
	type DocsGroup,
	type DocsLink,
	type DocsPage,
	docsContents,
	parseDocsPage,
} from "../../docs.js";
import type { BartlebyError } from "../../errors.js";
import { readBytes, readIfExists } from "../../files.js";
import { pathToLink } from "../../link-paths.js";
import { errors, warnings } from "../../messages.js";
import { readAsset } from "../../paths.js";
import { displayPath, type Plan } from "../../plan.js";
import { renderHtml } from "../../templates.js";
import { type Footer, renderFooter } from "./footer.js";
import {
	ASSETS_OUT,
	DOCS_OUT,
	linkBetween,
	type Site,
	siteLink,
} from "./links.js";

/**
 * Where a page goes in _site/: docs/guides/install/ for guides/install.md. An
 * index or README is its directory's page.
 */
const pagePlace = (file: string) =>
	`${DOCS_OUT}${file.replace(/\.md$/i, "")}/`.replace(
		/\/(index|README)\/$/,
		"/",
	);

/** The values the docs share with the project page. */
interface DocsValues {
	siteUrl: string;
	footer: Footer;
	[value: string]: unknown;
}

export interface Docs {
	/** The docs directory, as an absolute path. */
	directory: string;
	/** index.md's text. */
	index: string;
	/** index.md as the reader sees it, such as docs/index.md. */
	indexShown: string;
	/** The menu: the groups in index.md's Contents section, with index.md above them unless it's in one. */
	groups: DocsGroup[];
	/** Every page in the contents, in order. */
	pages: DocsLink[];
}

/** Puts index.md at the top of the menu, above the groups, unless its Contents section lists it. */
function addFirstPage(groups: DocsGroup[]): void {
	const isListed = groups.some(({ pages }) =>
		pages.some(({ file }) => file === "index.md"),
	);
	if (isListed) return;
	const first: DocsLink = { file: "index.md", title: "Getting started" };
	if (groups[0]?.label === "") groups[0].pages.unshift(first);
	else groups.unshift({ label: "", pages: [first] });
}

/** An error for each page with the same address as an earlier one, such as guides/index.md after guides.md. */
function sameAddresses(pages: DocsLink[], directory: string): BartlebyError[] {
	const files = new Map<string, string>();
	const problems: BartlebyError[] = [];
	for (const { file } of pages) {
		const place = pagePlace(file);
		const other = files.get(place);
		if (other === undefined) {
			files.set(place, file);
			continue;
		}
		problems.push(
			errors.sameAddress(
				`${directory}/${file}`,
				`${directory}/${other}`,
				place,
				`${directory}/index.md`,
			),
		);
	}
	return problems;
}

/**
 * The project's docs, from the directory in docs_directory: index.md, and the
 * pages it lists. Without that setting, a project has no docs. `problems` are
 * the errors that stop the docs from being built, in the order to fix them.
 */
export async function readDocs(
	root: string,
	config: ProjectConfig,
): Promise<{ docs: Docs | undefined; problems: BartlebyError[] }> {
	const saved = textSetting(config, "docs_directory");
	if (saved === undefined) return { docs: undefined, problems: [] };
	const directory = path.resolve(root, saved);
	const file = path.join(directory, "index.md");
	const shown = path.relative(root, file).split(path.sep).join("/");
	const index = await readIfExists(file, shown);
	if (index === undefined)
		return { docs: undefined, problems: [errors.noDocsIndex(shown)] };
	const { groups, otherLines } = docsContents(index);
	addFirstPage(groups);
	const pages = groups.flatMap((group) => group.pages);
	const problems = [
		...otherLines.map((line) => errors.notOnlyLink(shown, line)),
		...sameAddresses(pages, path.posix.dirname(shown)),
	];
	return {
		docs: { directory, index, indexShown: shown, groups, pages },
		problems,
	};
}

/** Where each page goes in _site/, by its file's absolute path. */
export function docsPlaces({ directory, pages }: Docs): [string, string][] {
	return pages.map(({ file }) => [
		path.resolve(directory, file),
		pagePlace(file),
	]);
}

/** A page in the contents, ready for its layout. */
export interface ReadPage {
	link: DocsLink;
	/** The page's file as the reader sees it, such as docs/install.md. */
	shown: string;
	page: DocsPage;
}

/**
 * Reads index.md and each page it lists, and works out where their links go.
 * Leaves out a page that doesn't exist, because siteLink notes the link to it in
 * index.md.
 */
export async function readDocsPages(
	{ directory, index, pages }: Docs,
	site: Site,
): Promise<ReadPage[]> {
	const read: ReadPage[] = [];
	for (const link of pages) {
		const file = path.resolve(directory, link.file);
		const shown = displayPath(site.root, file);
		const isIndex = link.file === "index.md";
		const source = isIndex ? index : await readIfExists(file, shown);
		if (source === undefined) continue;
		const page = await parseDocsPage(
			source,
			(found) => siteLink(site, file, found),
			isIndex,
		);
		read.push({ link, shown, page });
	}
	return read;
}

/** The Markdown files in the docs directory that index.md doesn't list, as absolute paths. */
export async function notListed({ directory, pages }: Docs): Promise<string[]> {
	const listed = new Set(
		pages.map(({ file }) => path.resolve(directory, file)),
	);
	const files = await readdir(directory, { recursive: true });
	return files
		.filter((file) => /\.md$/i.test(file))
		.map((file) => path.join(directory, file))
		.filter((file) => !listed.has(file))
		.sort();
}

/**
 * What search looks through, as search.json has it: the text under each heading
 * on each page. Each address starts from the index's own directory.
 */
function searchIndex(read: ReadPage[]): string {
	const entries = read.flatMap(({ link, page }) => {
		const address = linkBetween(ASSETS_OUT, pagePlace(link.file));
		return page.sections.map(({ heading, id, text }) => ({
			page: link.title,
			heading,
			url: heading ? `${address}#${id}` : address,
			text,
		}));
	});
	return JSON.stringify(entries);
}

/**
 * Plans the docs in `out`, which is _site/: each of these pages, the images they
 * use, and in _bartleby/, docs.css and docs.js. With more than one page, adds
 * search. Warns about a section with nothing in it, which the page leaves out.
 */
export async function planDocs(
	plan: Plan,
	out: string,
	{ groups, pages }: Docs,
	read: ReadPage[],
	{ images }: Site,
	values: DocsValues,
	ctx: Context,
): Promise<void> {
	for (const { shown, page } of read) {
		if (!page.title) throw errors.noDocsTitle(shown);
		if (page.empty.length > 0)
			ctx.stderr.write(`${warnings.emptySections(shown, page.empty)}\n`);
	}

	for (const [image, place] of images)
		plan.write(
			path.join(out, place),
			await readBytes(image, plan.display(image)),
		);
	for (const asset of ["docs.css", "docs.js"])
		plan.write(path.join(out, ASSETS_OUT, asset), await readAsset(asset));
	// On its own, the first page has nothing to find that isn't already in view.
	const hasSearch = read.length > 1;
	if (hasSearch) {
		const script = "docs-search.js";
		plan.write(path.join(out, ASSETS_OUT, script), await readAsset(script));
		plan.write(path.join(out, ASSETS_OUT, "search.json"), searchIndex(read));
	}
	for (const [i, { link, page }] of read.entries()) {
		const place = pagePlace(link.file);
		const linkTo = (to: DocsLink | undefined) =>
			to
				? { title: to.title, href: linkBetween(place, pagePlace(to.file)) }
				: null;
		// From this page to the docs directory, and so to the project page above it.
		const up = "../".repeat(place.split("/").length - 2);
		const html = await renderHtml("site/docs.html.njk", {
			...values,
			page,
			hasSearch,
			url: new URL(pathToLink(place), values.siteUrl).href,
			up,
			footer: await renderFooter(values.footer, `${up}../`),
			groups: groups.map(({ label, pages }) => ({
				label,
				pages: pages.map((to) => ({ ...linkTo(to), current: to === link })),
			})),
			previous: linkTo(pages[i - 1]),
			next: linkTo(pages[i + 1]),
		});
		plan.write(path.join(out, place, "index.html"), html);
	}
}
