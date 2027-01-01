// Turns a project page's Markdown into the parts of its HTML page: the title
// from the # heading, an intro, and a section for each ## heading.

import type { Token } from "markdown-it";
import MarkdownIt from "markdown-it";

// HTML is allowed, so a page can hold a live demo.
export const markdown = new MarkdownIt({ html: true, linkify: true });

// Turns an address that starts with https:// or http:// into a link, as GitHub
// does. Without a scheme, a file name such as readme.md could become one too.
markdown.linkify.set({ fuzzyLink: false, fuzzyEmail: false });
for (const scheme of ["ftp:", "mailto:", "//"]) {
	markdown.linkify.add(scheme, null);
}

/** Settings between --- lines at the top of a file, which other tools for docs use. */
const FRONT_MATTER = /^---[ \t]*\n[\w-]+[ \t]*:[\s\S]*?\n---[ \t]*(?=\n|$)/;

// Leaves out front matter. Its lines stay, empty, so line numbers don't change.
markdown.core.ruler.after("normalize", "front_matter", (state) => {
	state.src = state.src.replace(FRONT_MATTER, (text) =>
		text.replace(/[^\n]/g, ""),
	);
});

// A long line in a code block scrolls. In Safari, the keyboard can scroll only
// what it can focus, so each code block takes focus.
for (const name of ["fence", "code_block"] as const) {
	const render = markdown.renderer.rules[name];
	if (!render) throw new Error(`markdown-it has no ${name} rule.`);
	markdown.renderer.rules[name] = (...args) =>
		render(...args).replace(/^<pre/, '<pre tabindex="0"');
}

// A wide table scrolls in a box of its own, so it doesn't move the page. The box
// takes focus too, so the keyboard can scroll it.
markdown.renderer.rules.table_open = () =>
	'<div class="table-scroll" role="group" aria-label="Table" tabindex="0">\n<table>\n';
markdown.renderer.rules.table_close = () => "</table>\n</div>\n";

/** An HTML block whose first element has the class "wide-figure", on its own or among others. */
const WIDE =
	/^<[a-z][\w-]*\b[^>]*\bclass\s*=\s*(["'])(?:[^"']*\s)?wide-figure(?:\s[^"']*)?\1/i;

/**
 * A tag, or something that can have one in it that doesn't count: a comment, or
 * an element whose contents are only text. The groups are that element's name,
 * the tag's slash if it's a closing tag, and the tag's name.
 */
export const TAGS =
	/<!--[\s\S]*?-->|<(script|style|textarea)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-z][\w-]*)(?:"[^"]*"|'[^']*'|[^"'>])*>/gi;

/** Where the first element in `html` ends, after its closing tag. Undefined if it's never closed. */
function elementEnd(html: string): number | undefined {
	const name = /^\s*<([a-z][\w-]*)/i.exec(html)?.[1]?.toLowerCase();
	let open = 0;
	for (const match of html.matchAll(TAGS)) {
		const [text, , slash, tag] = match;
		if (tag?.toLowerCase() !== name) continue;
		open += slash ? -1 : 1;
		if (open === 0) return match.index + text.length;
	}
	return undefined;
}

// markdown-it's own rule for HTML blocks, which the one below calls. The package
// doesn't export it, so it comes from a parser with every other rule turned off.
const htmlOnly = new MarkdownIt({ html: true });
htmlOnly.block.ruler.enableOnly("html_block");
const [htmlBlock] = htmlOnly.block.ruler.getRules("");
if (!htmlBlock) throw new Error("markdown-it has no html_block rule.");

// Markdown ends an HTML block at a blank line. A wide part goes on to the line
// with its closing tag, so a demo can have blank lines and any indentation.
markdown.block.ruler.at(
	"html_block",
	(state, startLine, endLine, silent) => {
		if (!htmlBlock(state, startLine, endLine, silent)) return false;
		const token = state.tokens.at(-1);
		if (silent || !token || state.level > 0) return true;
		if (!WIDE.test(token.content.trim())) return true;
		const rest = state.getLines(startLine, endLine, state.blkIndent, true);
		const end = elementEnd(rest);
		if (end === undefined) return true;
		const nextLine = startLine + rest.slice(0, end).split("\n").length;
		if (nextLine <= state.line) return true;
		state.line = nextLine;
		token.map = [startLine, nextLine];
		token.content = state.getLines(startLine, nextLine, state.blkIndent, true);
		return true;
	},
	// What an HTML block can come right after, with no blank line, as in markdown-it.
	{ alt: ["paragraph", "reference", "blockquote"] },
);

// markdown-it knows which lines a paragraph is on, but not which one a link in it
// is on. So each link and image also keeps how many lines come before it there.
// markdown-it's own rules come from parsers with every other rule turned off, as
// above.
for (const [name, type] of [
	["link", "link_open"],
	["image", "image"],
] as const) {
	const only = new MarkdownIt();
	only.inline.ruler.enableOnly(name);
	const [rule] = only.inline.ruler.getRules("");
	if (!rule) throw new Error(`markdown-it has no ${name} rule.`);
	markdown.inline.ruler.at(name, (state, silent) => {
		const { pos } = state;
		const before = state.tokens.length;
		if (!rule(state, silent)) return false;
		if (silent) return true;
		const added = state.tokens.slice(before);
		const token = added.find((token) => token.type === type);
		const linesBefore = state.src.slice(0, pos).split("\n").length - 1;
		if (token) token.meta = { linesBefore };
		return true;
	});
}

/**
 * A run of Markdown rendered as HTML. A wide part is an HTML block whose
 * element has the class "wide-figure", such as <figure class="wide-figure">, up
 * to its closing tag: it sits across the whole page rather than in the text column.
 */
export interface Part {
	html: string;
	wide: boolean;
}

export interface Section {
	/** The section's id, from its label, such as "install". */
	id: string;
	/** The ## heading's text, as HTML. */
	label: string;
	parts: Part[];
}

export interface Page {
	/** The # heading's text without markup, for <title>. */
	title: string;
	/** The # heading's text, as HTML. */
	titleHtml: string;
	/** Everything before the first ## heading, apart from the title. */
	intro: Part[];
	sections: Section[];
}

/** True for an HTML block with nothing but comments, such as the guidance in a new page. It's left out of the HTML. */
function isOnlyComments(html: string): boolean {
	return html.replace(/<!--[\s\S]*?-->/g, "").trim() === "";
}

/** True for a comment on its own, such as the guidance in a new page. */
export const isComment = (token: Token) =>
	token.type === "html_block" && isOnlyComments(token.content);

export const isHeading = (token: Token | undefined, tag: string) =>
	token?.type === "heading_open" && token.tag === tag && token.level === 0;

/** A section whose lists of links get the class link-list. */
interface LinkSection {
	/** True if a link can have a description after it. */
	describes: boolean;
}

/** The sections whose lists of links get their own layout, by heading in lowercase. */
const LINK_SECTIONS = new Map<string, LinkSection>([
	["docs", { describes: true }],
	["writing", { describes: false }],
]);

/**
 * One item in a list of links, as HTML. It's only a link, or in a list of
 * guides, it can also have a colon and a description, as in
 * [Settings](../docs/settings.md): Look up a setting. The description goes in a
 * <span>, without the colon. Undefined for anything else.
 */
function linkItem(
	tokens: Token[],
	section: LinkSection,
	env: Record<string, unknown>,
): string | undefined {
	const [first, inline] = tokens;
	const children = inline?.children ?? [];
	// More than a paragraph's three tokens is another paragraph or list.
	if (first?.type !== "paragraph_open" || tokens.length !== 3) return undefined;
	if (children[0]?.type !== "link_open") return undefined;

	const render = (part: Token[]) =>
		markdown.renderer.renderInline(part, markdown.options, env);
	const end = children.findIndex((child) => child.type === "link_close") + 1;
	const link = render(children.slice(0, end));
	const rest = render(children.slice(end)).trim();
	if (rest === "") return `<li>${link}</li>`;
	if (!section.describes || !rest.startsWith(":")) return undefined;
	return `<li>${link}<span>${rest.slice(1).trim()}</span></li>`;
}

/**
 * A bulleted list of links as HTML, with the class link-list. Undefined
 * if linkItem can't use one of its items.
 */
function linkList(
	tokens: Token[],
	section: LinkSection,
	env: Record<string, unknown>,
): string | undefined {
	const items: string[] = [];
	let start = 0;
	for (const [i, { type, level }] of tokens.entries()) {
		if (level !== 1) continue;
		if (type === "list_item_open") start = i + 1;
		if (type !== "list_item_close") continue;
		const item = linkItem(tokens.slice(start, i), section, env);
		if (item === undefined) return undefined;
		items.push(item);
	}
	return `<ul class="link-list">\n${items.join("\n")}\n</ul>\n`;
}

/**
 * Groups block tokens into parts, leaving out comments. With `linkSection`, a
 * list of links gets its own layout. Any other list stays as it is.
 */
function toParts(
	tokens: Token[],
	env: Record<string, unknown>,
	linkSection?: LinkSection,
): Part[] {
	const parts: Part[] = [];
	let html = "";
	let run: Token[] = [];
	const renderRun = () => {
		html += markdown.renderer.render(run, markdown.options, env);
		run = [];
	};
	const flush = () => {
		renderRun();
		if (html !== "") parts.push({ html: html.trimEnd(), wide: false });
		html = "";
	};
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token || isComment(token)) continue;
		if (linkSection && token.type === "bullet_list_open" && token.level === 0) {
			const isEnd = ({ type, level }: Token, at: number) =>
				at > i && type === "bullet_list_close" && level === 0;
			const end = tokens.findIndex(isEnd);
			const list = linkList(tokens.slice(i, end + 1), linkSection, env);
			if (list !== undefined) {
				renderRun();
				html += list;
				i = end;
				continue;
			}
		}
		if (token.type === "html_block" && WIDE.test(token.content.trim())) {
			flush();
			parts.push({ html: token.content.trimEnd(), wide: true });
			continue;
		}
		run.push(token);
	}
	flush();
	return parts;
}

/**
 * Gives each heading an id, worked out as GitHub does, so a link to it works in
 * both places. A heading with no letters or digits gets the id "section".
 */
export function addHeadingIds(tokens: Token[]): void {
	const taken = new Set<string>();
	for (const [i, token] of tokens.entries()) {
		if (token.type !== "heading_open") continue;
		const base =
			plainText(tokens[i + 1]?.children ?? [])
				.toLowerCase()
				.replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
				.replaceAll(" ", "-") || "section";
		let id = base;
		for (let n = 1; taken.has(id); n++) id = `${base}-${n}`;
		taken.add(id);
		token.attrSet("id", id);
	}
}

export interface Heading {
	/** The heading's text, as Markdown. */
	text: string;
	/** The heading's first line, counting from 0. */
	start: number;
	/** The line after the heading. */
	end: number;
}

/**
 * Each h1 or h2 heading, in order. A line that starts with # in a code block
 * or a comment isn't a heading.
 */
export function headings(source: string, tag: "h1" | "h2"): Heading[] {
	const tokens = markdown.parse(source, {});
	const found: Heading[] = [];
	for (const [i, token] of tokens.entries()) {
		if (!isHeading(token, tag) || !token.map) continue;
		const [start, end] = token.map;
		found.push({ text: tokens[i + 1]?.content ?? "", start, end });
	}
	return found;
}

/** The text of each ## heading, in order. */
export function sectionHeadings(source: string): string[] {
	return headings(source, "h2").map((heading) => heading.text);
}

/** The text of each ## heading with nothing under it but comments, such as the guidance in a new README. */
export function emptySections(source: string): string[] {
	const lines = source.split(/\r?\n/);
	const found = headings(source, "h2");
	const empty: string[] = [];
	for (const [i, { text, end }] of found.entries()) {
		const under = lines.slice(end, found[i + 1]?.start).join("\n");
		if (isOnlyComments(under)) empty.push(text);
	}
	return empty;
}

/**
 * True if a comment is all there is between the title and the first ##
 * heading, such as the guidance in a new README. `tagline` can be there too.
 */
export function needsIntro(source: string, tagline = ""): boolean {
	const [title] = headings(source, "h1");
	if (!title) return false;
	const section = headings(source, "h2").find(
		({ start }) => start > title.start,
	);
	const lines = source.split(/\r?\n/);
	const under = lines.slice(title.end, section?.start).join("\n");
	return under.includes("<!--") && isOnlyComments(under.replace(tagline, ""));
}

/** A heading's words, without images, links, or other markup. */
export function plainText(tokens: Token[]): string {
	return tokens
		.map((token) => {
			if (token.type === "text" || token.type === "code_inline")
				return token.content;
			if (token.type === "softbreak" || token.type === "hardbreak") return " ";
			return "";
		})
		.join("")
		.trim();
}

/** The alt text of a heading's images, for a heading that's only a logo. */
function altText(tokens: Token[]): string {
	return tokens
		.filter((token) => token.type === "image")
		.map((token) => token.content)
		.join(" ");
}

/** Some of a file's Markdown, on one line. */
export interface LineText {
	/** As the file has it. */
	source: string;
	/** Without images, links, or other markup. */
	plain: string;
}

/** The text in `token`, on one line. */
function lineText(token: Token | undefined): LineText {
	const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
	return {
		source: oneLine(token?.content ?? ""),
		plain: oneLine(plainText(token?.children ?? [])),
	};
}

/**
 * Where the title starts in `tokens`: the first # heading. Undefined if there
 * is none, or an <h1> comes before it, because then that's the title.
 */
function titleStart(tokens: Token[]): number | undefined {
	for (const [i, token] of tokens.entries()) {
		if (isHeading(token, "h1")) return i;
		if (token.type === "html_block" && /<h1[\s>]/i.test(token.content))
			return undefined;
	}
	return undefined;
}

/**
 * The title's text. Undefined if there's no title, or it has no text, such as
 * one that's only a logo.
 */
export function titleText(source: string): LineText | undefined {
	const tokens = markdown.parse(source, {});
	const start = titleStart(tokens);
	if (start === undefined) return undefined;
	const title = lineText(tokens[start + 1]);
	return title.plain ? title : undefined;
}

/**
 * The paragraph right under the title. Undefined if there's no title,
 * something else is under it, or the paragraph has an image or HTML in it,
 * such as a row of badges.
 */
export function paragraphUnderTitle(source: string): LineText | undefined {
	const tokens = markdown.parse(source, {});
	const start = titleStart(tokens);
	if (start === undefined) return undefined;
	// A heading is three tokens: its start, its text, and its end.
	const under = tokens.slice(start + 3).filter((token) => !isComment(token));
	const [first, inline] = under;
	if (first?.type !== "paragraph_open" || !inline) return undefined;
	const children = inline.children ?? [];
	if (children.some(({ type }) => type === "image" || type === "html_inline"))
		return undefined;
	return lineText(inline);
}

/**
 * Splits the page's Markdown into its title, intro, and sections, leaving out
 * a section with nothing in it. Undefined when it has no # heading before its
 * first ## heading.
 */
export function parsePage(source: string): Page | undefined {
	return toPage(markdown.parse(source, {}));
}

/** A link or image in a page's Markdown. */
export interface PageLink {
	/** The address, as the Markdown has it. */
	url: string;
	/** The line it starts on, counting from 1. */
	line: number;
	isImage: boolean;
}

/** Changes the address of each link and image in a page's tokens to the one `address` returns. HTML stays as it is. */
export async function changeLinks(
	tokens: Token[],
	address: (link: PageLink) => Promise<string>,
): Promise<void> {
	let start = 0;
	for (const token of tokens) {
		// The text in a table's cell has no line of its own, so it uses its row's.
		start = token.map?.[0] ?? start;
		for (const child of token.children ?? []) {
			const isImage = child.type === "image";
			const name = isImage ? "src" : "href";
			const url = child.attrGet(name);
			if (url === null) continue;
			const line = start + Number(child.meta?.linesBefore ?? 0) + 1;
			child.attrSet(name, await address({ url: String(url), line, isImage }));
		}
	}
}

/** The same as parsePage, for a page that's already in tokens. */
export function toPage(tokens: Token[]): Page | undefined {
	addHeadingIds(tokens);
	const env: Record<string, unknown> = {};
	const inline = (token: Token | undefined) => {
		const children = token?.children ?? [];
		return {
			text: plainText(children) || altText(children),
			html: markdown.renderer.renderInline(children, markdown.options, env),
		};
	};

	let title: { text: string; html: string } | undefined;
	const intro: Token[] = [];
	const sections: {
		id: string;
		label: { text: string; html: string };
		tokens: Token[];
	}[] = [];
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token) continue;
		if (isHeading(token, "h1") && !title && sections.length === 0) {
			title = inline(tokens[i + 1]);
			i += 2;
			continue;
		}
		if (isHeading(token, "h2")) {
			sections.push({
				id: String(token.attrGet("id")),
				label: inline(tokens[i + 1]),
				tokens: [],
			});
			i += 2;
			continue;
		}
		(sections.at(-1)?.tokens ?? intro).push(token);
	}
	if (!title) return undefined;

	return {
		title: title.text,
		titleHtml: title.html,
		intro: toParts(intro, env),
		sections: sections
			.map(({ id, label, tokens }) => ({
				id,
				label: label.html,
				parts: toParts(
					tokens,
					env,
					LINK_SECTIONS.get(label.text.toLowerCase()),
				),
			}))
			.filter(({ parts }) => parts.length > 0),
	};
}
