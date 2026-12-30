// What search on the docs pages looks through: the text under each heading.
// assets/docs-search.js reads it in the browser.

import type { Token } from "markdown-it";
import { markdown, plainText, TAGS } from "./site.js";

export interface SearchSection {
	/** The heading's text, without markup. Empty for the top of the page. */
	heading: string;
	/** The heading's id. */
	id: string;
	/** Everything under the heading, without markup, on one line. */
	text: string;
}

/** A tag that can be in the middle of a sentence, so it leaves no space behind. */
const INLINE_TAG =
	/^<\/?(?:a|abbr|b|cite|code|em|i|kbd|mark|q|s|samp|small|span|strong|sub|sup|u|var)\b/i;

/** The text in some HTML, without its tags and comments. */
function htmlText(html: string): string {
	const text = html.replace(TAGS, (tag) => (INLINE_TAG.test(tag) ? "" : " "));
	// unescapeAll turns &lt; into <. It also takes out backslashes, so double them first.
	return markdown.utils.unescapeAll(text.replaceAll("\\", "\\\\"));
}

/** The text of a piece of a paragraph, table cell, or bullet. Images have none. */
function pieceText(piece: Token): string {
	if (piece.type === "html_inline") return htmlText(piece.content);
	if (piece.type === "softbreak" || piece.type === "hardbreak") return " ";
	if (piece.type === "image") return "";
	return piece.content;
}

/** The text of a token that isn't a heading. */
function tokenText(token: Token): string {
	if (token.type === "html_block") return htmlText(token.content);
	if (token.type === "inline")
		return (token.children ?? []).map(pieceText).join("");
	return token.content;
}

/** The text under each heading, in order. A heading in a list or a quote counts as text. */
export function searchSections(tokens: Token[]): SearchSection[] {
	const sections: SearchSection[] = [];
	for (let i = 0; i < tokens.length; i++) {
		const token = tokens[i];
		if (!token) continue;
		if (token.type === "heading_open" && token.level === 0) {
			const heading = plainText(tokens[i + 1]?.children ?? []);
			sections.push({
				heading: token.tag === "h1" ? "" : heading,
				id: String(token.attrGet("id") ?? ""),
				text: "",
			});
			// A heading is three tokens: its start, its text, and its end.
			i += 2;
			continue;
		}
		const section = sections.at(-1);
		if (section) section.text += ` ${tokenText(token)}`;
	}
	for (const section of sections)
		section.text = section.text.replace(/\s+/g, " ").trim();
	return sections;
}
