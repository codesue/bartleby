// Turns a project page's Markdown into the parts of its HTML page: the title
// from the # heading, an intro, and a section for each ## heading.

import type { Token } from "markdown-it";
import MarkdownIt from "markdown-it";
import { slugify } from "./slug.js";

// HTML is allowed, so a page can hold a live demo.
export const markdown = new MarkdownIt({ html: true });

// A long line in a code block scrolls. In Safari, the keyboard can scroll only
// what it can focus, so each code block takes focus.
for (const name of ["fence", "code_block"] as const) {
	const render = markdown.renderer.rules[name];
	if (!render) throw new Error(`markdown-it has no ${name} rule.`);
	markdown.renderer.rules[name] = (...args) =>
		render(...args).replace(/^<pre/, '<pre tabindex="0"');
}

/** An HTML block whose first element has the class "wide". */
const WIDE = /^<[a-z][\w-]*\b[^>]*\bclass\s*=\s*["'][^"']*\bwide\b/i;

/**
 * A tag, or something that can have one in it that doesn't count: a comment, or
 * an element whose contents are only text. The groups are that element's name,
 * the tag's slash if it's a closing tag, and the tag's name.
 */
const TAGS =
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

/**
 * A run of Markdown rendered as HTML. A wide part is an HTML block whose
 * element has the class "wide", such as <figure class="wide">, up to its
 * closing tag: it sits across the whole page rather than in the text column.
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

/** Groups block tokens into parts, leaving out comments. */
function toParts(tokens: Token[], env: Record<string, unknown>): Part[] {
	const parts: Part[] = [];
	let run: Token[] = [];
	const flush = () => {
		if (run.length === 0) return;
		parts.push({
			html: markdown.renderer.render(run, markdown.options, env).trimEnd(),
			wide: false,
		});
		run = [];
	};
	for (const token of tokens) {
		if (isComment(token)) continue;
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

/** A unique id for each label, such as "install", then "install-2". */
function sectionId(label: string, taken: Set<string>): string {
	const base = slugify(label) || "section";
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
	taken.add(id);
	return id;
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

/**
 * The first # heading as plain text, without images, links, or other markup.
 * Undefined if there is none, or it has no text.
 */
export function titleText(source: string): string | undefined {
	const tokens = markdown.parse(source, {});
	const at = tokens.findIndex((token) => isHeading(token, "h1"));
	if (at === -1) return undefined;
	return plainText(tokens[at + 1]?.children ?? []) || undefined;
}

/**
 * Splits the page's Markdown into its title, intro, and sections, leaving out
 * a section with nothing in it. Undefined when it has no # heading before its
 * first ## heading.
 */
export function parsePage(source: string): Page | undefined {
	return toPage(markdown.parse(source, {}));
}

/** Changes the address of each link and image in a page's tokens to the one `link` returns. HTML stays as it is. */
export async function changeLinks(
	tokens: Token[],
	link: (url: string, isImage: boolean) => Promise<string>,
): Promise<void> {
	for (const child of tokens.flatMap((token) => token.children ?? [])) {
		const isImage = child.type === "image";
		const name = isImage ? "src" : "href";
		const url = child.attrGet(name);
		if (url !== null) child.attrSet(name, await link(String(url), isImage));
	}
}

/** The same as parsePage, for a page that's already in tokens. */
export function toPage(tokens: Token[]): Page | undefined {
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
	const sections: { label: { text: string; html: string }; tokens: Token[] }[] =
		[];
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token) continue;
		if (isHeading(token, "h1") && !title && sections.length === 0) {
			title = inline(tokens[i + 1]);
			i += 2;
			continue;
		}
		if (isHeading(token, "h2")) {
			sections.push({ label: inline(tokens[i + 1]), tokens: [] });
			i += 2;
			continue;
		}
		(sections.at(-1)?.tokens ?? intro).push(token);
	}
	if (!title) return undefined;

	const taken = new Set<string>();
	return {
		title: title.text,
		titleHtml: title.html,
		intro: toParts(intro, env),
		sections: sections
			.map(({ label, tokens }) => ({
				id: sectionId(label.text, taken),
				label: label.html,
				parts: toParts(tokens, env),
			}))
			.filter(({ parts }) => parts.length > 0),
	};
}
