// Turns a project's docs into the parts of their HTML pages. index.md is the
// first page, and its Contents section lists the others. That section sets which
// pages are on the site, their order, and their groups.

import type { Token } from "markdown-it";
import MarkdownIt from "markdown-it";
import { linkToPath } from "./link-paths.js";
import { type SearchSection, searchSections } from "./search.js";
import {
	changeLinks,
	isComment,
	isHeading,
	markdown,
	type PageLink,
	plainText,
} from "./site.js";

export interface DocsLink {
	/** The page's file, relative to the docs directory, such as guides/install.md. */
	file: string;
	/** The text of its link in index.md. */
	title: string;
}

export interface DocsGroup {
	/** The ### heading above the list. Empty for a list with none. */
	label: string;
	pages: DocsLink[];
}

export interface DocsContents {
	groups: DocsGroup[];
	/** The line, counting from 1, where each thing that isn't a ### heading or a bullet with only a link to a page starts. */
	otherLines: number[];
}

export interface DocsPage {
	/** The # heading's text, without markup. Empty for a page with no # heading. */
	title: string;
	/** The first paragraph's text, without markup. */
	description: string;
	html: string;
	/** The ## headings the page leaves out, because there's nothing under them but comments. */
	empty: string[];
	/** The text under each heading, for search. */
	sections: SearchSection[];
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

/** Where the Contents section of index.md starts and ends, if it has one. */
function contentsRange(tokens: Token[]) {
	const start = tokens.findIndex(
		(token, i) =>
			isHeading(token, "h2") &&
			plainText(tokens[i + 1]?.children ?? []).toLowerCase() === "contents",
	);
	if (start === -1) return undefined;
	const next = tokens.findIndex(
		(token, i) =>
			i > start && (isHeading(token, "h1") || isHeading(token, "h2")),
	);
	return { start, end: next === -1 ? tokens.length : next };
}

/** How deep the text of a bullet is, in a list that isn't inside another one. */
const BULLET_LEVEL = 3;

/** The page that a bullet links to, or undefined if there's anything else in it. */
function bulletPage(text: Token): DocsLink | undefined {
	if (text.level !== BULLET_LEVEL) return undefined;
	const children = text.children ?? [];
	const file = pageFile(children[0]);
	const end = children.findIndex((child) => child.type === "link_close");
	if (!file || end !== children.length - 1) return undefined;
	return { file, title: plainText(children.slice(0, end)) };
}

/** The pages that the bullets link to, each listed once. Each ### heading starts a group. */
function contentsGroups(tokens: Token[]): DocsGroup[] {
	let group: DocsGroup = { label: "", pages: [] };
	const groups = [group];
	const seen = new Set(["index.md"]);
	for (const [i, token] of tokens.entries()) {
		if (isHeading(token, "h3")) {
			group = { label: plainText(tokens[i + 1]?.children ?? []), pages: [] };
			groups.push(group);
			continue;
		}
		const page = token.type === "inline" ? bulletPage(token) : undefined;
		if (!page || seen.has(page.file)) continue;
		seen.add(page.file);
		group.pages.push(page);
	}
	return groups.filter(({ pages }) => pages.length > 0);
}

/** True for a bullet with only a link to a page, and for the list and paragraph around it. */
function isPageBullet(token: Token): boolean {
	if (token.type === "inline") return bulletPage(token) !== undefined;
	return /^(bullet_list|list_item|paragraph)_/.test(token.type);
}

/** The line, counting from 1, where each thing that isn't a comment, a ### heading, or a page's bullet starts. */
function findOtherLines(tokens: Token[]): number[] {
	const lines: number[] = [];
	// The line after the last thing noted, so a table counts once, not once a row.
	let notedTo = 0;
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token || isComment(token)) continue;
		if (isHeading(token, "h3")) {
			// A heading is three tokens: its start, its text, and its end.
			i += 2;
			continue;
		}
		if (isPageBullet(token)) continue;
		if (!token.map || token.map[0] < notedTo) continue;
		lines.push(token.map[0] + 1);
		notedTo = token.map[1];
	}
	return lines;
}

/**
 * The pages under ## Contents in index.md, in groups. Each ### heading starts a
 * group. Notes the line of anything else that isn't a bullet with only a link to
 * a page, and goes on to the rest.
 */
export function docsContents(source: string): DocsContents {
	const all = markdown.parse(source, {});
	const range = contentsRange(all);
	if (!range) return { groups: [], otherLines: [] };
	// A heading is three tokens: its start, its text, and its end.
	const tokens = all.slice(range.start + 3, range.end);
	return {
		groups: contentsGroups(tokens),
		otherLines: findOtherLines(tokens),
	};
}

/** Leaves out the Contents section, which the site shows as a menu. */
function withoutContents(tokens: Token[]): Token[] {
	const range = contentsRange(tokens);
	if (!range) return tokens;
	return [...tokens.slice(0, range.start), ...tokens.slice(range.end)];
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
 * A page's Markdown as HTML. `address` takes each link and image, and returns
 * the address it should have. `isIndex` is true for index.md. Its page leaves
 * out the Contents section, but `address` gets the links there too.
 */
export async function parseDocsPage(
	source: string,
	address: (link: PageLink) => Promise<string>,
	isIndex = false,
): Promise<DocsPage> {
	const env = {};
	const written = withoutEmpty(markdown.parse(source, env));
	const { empty } = written;
	await changeLinks(written.tokens, address);
	const tokens = isIndex ? withoutContents(written.tokens) : written.tokens;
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

	const html = renderer.render(tokens, markdown.options, env).trimEnd();
	return { ...page, html, empty, sections: searchSections(tokens) };
}
