// Turns a project's docs into the parts of their HTML pages. index.md is the
// contents: a page is on the site when index.md has it in a list, and the lists
// set the order and the groups.

import type { Token } from "markdown-it";
import MarkdownIt from "markdown-it";
import { linkToPath } from "./link-paths.js";
import {
	changeLinks,
	isComment,
	isHeading,
	markdown,
	plainText,
} from "./site.js";

export interface DocsLink {
	/** The page's file, relative to the docs directory, such as guides/install.md. */
	file: string;
	/** The text of its link in index.md. */
	title: string;
}

export interface DocsGroup {
	/** The ## heading above the list. Empty for a list with none. */
	label: string;
	pages: DocsLink[];
}

export interface DocsPage {
	/** The # heading's text, without markup. */
	title: string;
	/** The first paragraph's text, without markup. */
	description: string;
	html: string;
	/** The ## headings the page leaves out, because there's nothing under them but comments. */
	empty: string[];
}

// The docs' HTML is the same as the project page's, except that each table from
// Markdown gets a box to scroll in, so a wide one doesn't move the page. The
// keyboard can scroll only what it can focus.
const { renderer } = new MarkdownIt();
Object.assign(renderer.rules, markdown.renderer.rules, {
	table_open: () =>
		'<div class="docs-table" role="group" aria-label="Table" tabindex="0">\n<table>\n',
	table_close: () => "</table>\n</div>\n",
});

/** The page in the docs directory that a link in index.md goes to, if it goes to one. */
function pageFile(link: Token | undefined): string | undefined {
	const url = String(link?.attrGet("href") ?? "");
	const file = /^(?![a-z]+:|\/|\.\.\/)(?:\.\/)?(.+\.md)$/i.exec(url)?.[1];
	return file && linkToPath(file);
}

/**
 * The pages in index.md, in groups. A page is a link that starts a bullet and
 * goes to a Markdown file in the docs directory. Numbered lists are steps.
 */
export function docsContents(source: string): DocsGroup[] {
	const tokens = markdown.parse(source, {});
	let group: DocsGroup = { label: "", pages: [] };
	const groups = [group];
	const seen = new Set(["index.md"]);
	/** How many numbered lists this token is in. */
	let numbered = 0;
	for (const [i, token] of tokens.entries()) {
		if (token.type === "ordered_list_open") numbered++;
		if (token.type === "ordered_list_close") numbered--;
		if (isHeading(token, "h2")) {
			group = { label: plainText(tokens[i + 1]?.children ?? []), pages: [] };
			groups.push(group);
		}
		// A bullet's text comes after the start of the bullet and of its paragraph.
		const startsBullet = tokens[i - 2]?.type === "list_item_open";
		if (!startsBullet || numbered > 0) continue;
		const children = token.children ?? [];
		const file = pageFile(children[0]);
		if (!file || seen.has(file)) continue;
		seen.add(file);
		const end = children.findIndex((child) => child.type === "link_close");
		const title = plainText(children.slice(0, end));
		group.pages.push({ file, title });
	}
	return groups.filter(({ pages }) => pages.length > 0);
}

/** True for the parts of a list with nothing in it but links to pages. */
function onlyPages(token: Token): boolean {
	if (token.type !== "inline")
		return /^(bullet_list|list_item|paragraph)_/.test(token.type);
	const children = token.children ?? [];
	const end = children.findIndex((child) => child.type === "link_close");
	return pageFile(children[0]) !== undefined && end === children.length - 1;
}

/**
 * Marks each group in index.md that only repeats the contents: a heading, and a
 * list of links to pages. docs.css hides it where the contents are in view.
 */
function markRepeatedGroups(tokens: Token[]): void {
	for (const [i, heading] of tokens.entries()) {
		// A heading is three tokens: its start, its text, and its end.
		const list = tokens[i + 3];
		if (!isHeading(heading, "h2") || list?.type !== "bullet_list_open")
			continue;
		// The list ends at the next closing token that isn't inside it.
		const end = tokens.findIndex(
			(token, at) => at > i + 3 && token.level === 0 && token.nesting === -1,
		);
		const next = tokens[end + 1];
		const ends = !next || isHeading(next, "h1") || isHeading(next, "h2");
		if (!ends || !tokens.slice(i + 4, end).every(onlyPages)) continue;
		for (const part of [heading, list]) part.attrSet("data-in-contents", "");
	}
}

/**
 * Leaves out each comment on its own, and each ## heading with nothing else
 * under it, as the project page does. `empty` is the text of those headings.
 */
function withoutEmpty(all: Token[]): { tokens: Token[]; empty: string[] } {
	const written = all.filter((token) => !isComment(token));
	const tokens: Token[] = [];
	const empty: string[] = [];
	for (let i = 0; i < written.length; i++) {
		const token = written[i];
		if (!token) continue;
		// A heading is three tokens: its start, its text, and its end.
		const next = written[i + 3];
		if (isHeading(token, "h2") && (!next || isHeading(next, "h2"))) {
			empty.push(written[i + 1]?.content ?? "");
			i += 2;
			continue;
		}
		tokens.push(token);
	}
	return { tokens, empty };
}

/** A heading's id, worked out as GitHub does, so a link to it works in both places. */
function headingId(text: string, taken: Set<string>): string {
	const base = text
		.toLowerCase()
		.replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
		.replaceAll(" ", "-");
	let id = base;
	for (let n = 1; taken.has(id); n++) id = `${base}-${n}`;
	taken.add(id);
	return id;
}

/**
 * A page's Markdown as HTML. `link` takes the address of each link and image,
 * and returns the one the page should have. `isIndex` is true for index.md.
 * Undefined when the page has no # heading.
 */
export async function parseDocsPage(
	source: string,
	link: (url: string, isImage: boolean) => Promise<string>,
	isIndex = false,
): Promise<DocsPage | undefined> {
	const env = {};
	const { tokens, empty } = withoutEmpty(markdown.parse(source, env));
	if (isIndex) markRepeatedGroups(tokens);
	const ids = new Set<string>();
	const page = { title: "", description: "" };
	for (const [i, token] of tokens.entries()) {
		const text = plainText(tokens[i + 1]?.children ?? []);
		if (token.type === "heading_open") {
			token.attrSet("id", headingId(text, ids));
			if (isHeading(token, "h1")) page.title ||= text;
		}
		if (token.type === "paragraph_open") page.description ||= text;
	}
	if (!page.title) return undefined;
	await changeLinks(tokens, link);

	const html = renderer.render(tokens, markdown.options, env).trimEnd();
	return { ...page, html, empty };
}
