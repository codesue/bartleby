// Draws a project's social preview: the picture a shared link to its page
// shows. It's set like the page's dark theme: the name in Charter, the
// tagline in muted ink, and the page's address in the accent's link color.
// The text is drawn as paths from the bundled Charter, so the PNG needs no
// installed fonts and comes out the same everywhere. A character Charter
// doesn't have is left out.
import { Resvg } from "@resvg/resvg-js";
import type { Font } from "opentype.js";

export const SOCIAL_PREVIEW = {
	file: "social-preview.png",
	width: 1200,
	height: 630,
} as const;

const MARGIN = 88;
/** The text column. Wider lines are harder to take in at a glance. */
const TEXT_WIDTH = 720;
/** The name starts this large, and shrinks to fit, down to the smallest size. */
const NAME = { largest: 120, smallest: 64, baseline: 270 };
const TAGLINE = { size: 38, lineHeight: 52, firstBaseline: 340, lines: 3 };
const ADDRESS = { size: 28, baseline: SOCIAL_PREVIEW.height - MARGIN + 10 };
const ELLIPSIS = "…";

export interface SocialPreviewText {
	name: string;
	tagline: string;
	/** The page's address, as shown: you.github.io/project. */
	address: string;
}

export interface SocialPreviewColors {
	paper: string;
	ink: string;
	muted: string;
	link: string;
}

/** The address as shown on the preview: no https:// and no slash at the end. */
export function shownAddress(url: string): string {
	const { host, pathname } = new URL(url);
	return `${host}${pathname}`.replace(/\/+$/, "");
}

/** The characters in `texts` that Charter doesn't have, once each, in order. */
export function missingCharacters(charter: Font, texts: string[]): string[] {
	const missing = new Set<string>();
	for (const text of texts) {
		for (const character of Array.from(text.normalize("NFC"))) {
			if (/\s/.test(character)) continue;
			if (!charter.hasChar(character)) missing.add(character);
		}
	}
	return [...missing];
}

/** `text` with only the characters Charter has, and spaces closed up where one was left out. */
function inCharter(charter: Font, text: string): string {
	const kept = Array.from(text.normalize("NFC")).filter(
		(character) => /\s/.test(character) || charter.hasChar(character),
	);
	return kept.join("").replace(/\s+/g, " ").trim();
}

/** `text` as an SVG path, with its baseline starting at x, y. */
function draw(
	charter: Font,
	text: string,
	x: number,
	y: number,
	size: number,
	fill: string,
): string {
	const data = charter
		.getPath(text, x, y, size)
		.toPathData({ decimalPlaces: 2, flipY: false });
	if (!data) return "";
	return `  <path d="${data}" fill="${fill}"/>`;
}

/**
 * `text` shortened to fit `max` with an ellipsis, dropping a space or comma
 * before it. It ends after a whole word, unless its first word is too wide.
 */
function shorten(
	charter: Font,
	text: string,
	size: number,
	max: number,
): string {
	const trimEnd = (value: string) => value.replace(/[\s,.;:]+$/, "");
	const fits = (value: string) =>
		charter.getAdvanceWidth(value + ELLIPSIS, size) <= max;
	const words = text.split(" ");
	while (words.length > 1 && !fits(trimEnd(words.join(" ")))) words.pop();
	let shortened = trimEnd(words.join(" "));
	while (shortened && !fits(shortened))
		shortened = trimEnd(Array.from(shortened).slice(0, -1).join(""));
	return shortened + ELLIPSIS;
}

/** One line of `text`, shortened only if it doesn't fit. */
function fitLine(
	charter: Font,
	text: string,
	size: number,
	max: number,
): string {
	if (charter.getAdvanceWidth(text, size) <= max) return text;
	return shorten(charter, text, size, max);
}

/** `word` split into pieces that each fit `max`, for a word wider than a line. */
function breakWord(
	charter: Font,
	word: string,
	size: number,
	max: number,
): string[] {
	const pieces: string[] = [];
	let piece = "";
	for (const character of Array.from(word)) {
		if (piece && charter.getAdvanceWidth(piece + character, size) > max) {
			pieces.push(piece);
			piece = "";
		}
		piece += character;
	}
	if (piece) pieces.push(piece);
	return pieces;
}

/** `text` in as many lines as it takes for each to fit `max`. */
function breakLines(
	charter: Font,
	text: string,
	size: number,
	max: number,
): string[] {
	const lines: string[] = [];
	let line = "";
	for (const word of text.split(" ").filter(Boolean)) {
		const longer = line ? `${line} ${word}` : word;
		if (charter.getAdvanceWidth(longer, size) <= max) {
			line = longer;
			continue;
		}
		if (line) lines.push(line);
		const pieces = breakWord(charter, word, size, max);
		line = pieces.pop() ?? "";
		lines.push(...pieces);
	}
	if (line) lines.push(line);
	return lines;
}

/** True if the preview cuts `tagline` short, because it takes too many lines. */
export function cutsTagline(charter: Font, tagline: string): boolean {
	const text = inCharter(charter, tagline);
	const lines = breakLines(charter, text, TAGLINE.size, TEXT_WIDTH);
	return lines.length > TAGLINE.lines;
}

/** `text` wrapped to `max`, in up to `limit` lines. A last line that can't hold the rest ends in an ellipsis. */
function wrap(
	charter: Font,
	text: string,
	size: number,
	max: number,
	limit: number,
): string[] {
	const lines = breakLines(charter, text, size, max);
	if (lines.length <= limit) return lines;

	const kept = lines.slice(0, limit);
	const last = `${kept[limit - 1]} ${lines[limit]}`;
	kept[limit - 1] = shorten(charter, last, size, max);
	return kept;
}

/** The largest size, in steps of 4, at which `name` fits on one line. */
function nameSize(charter: Font, name: string): number {
	let size = NAME.largest;
	while (
		size > NAME.smallest &&
		charter.getAdvanceWidth(name, size) > TEXT_WIDTH
	)
		size -= 4;
	return size;
}

export function socialPreviewSvg(
	charter: Font,
	text: SocialPreviewText,
	colors: SocialPreviewColors,
): string {
	const { width, height } = SOCIAL_PREVIEW;
	const name = inCharter(charter, text.name);
	const tagline = inCharter(charter, text.tagline);
	const address = inCharter(charter, text.address);
	const size = nameSize(charter, name);
	const parts = [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
		`  <rect width="${width}" height="${height}" fill="${colors.paper}"/>`,
		draw(
			charter,
			fitLine(charter, name, size, TEXT_WIDTH),
			MARGIN,
			NAME.baseline,
			size,
			colors.ink,
		),
	];
	const lines = wrap(charter, tagline, TAGLINE.size, TEXT_WIDTH, TAGLINE.lines);
	for (const [index, line] of lines.entries()) {
		const y = TAGLINE.firstBaseline + index * TAGLINE.lineHeight;
		parts.push(draw(charter, line, MARGIN, y, TAGLINE.size, colors.muted));
	}
	parts.push(
		draw(
			charter,
			fitLine(charter, address, ADDRESS.size, width - 2 * MARGIN),
			MARGIN,
			ADDRESS.baseline,
			ADDRESS.size,
			colors.link,
		),
		"</svg>",
	);
	// A line whose characters were all left out draws nothing.
	return `${parts.filter(Boolean).join("\n")}\n`;
}

/** The social preview as a 1200 × 630 PNG. */
export function drawSocialPreview(
	charter: Font,
	text: SocialPreviewText,
	colors: SocialPreviewColors,
): Uint8Array {
	const resvg = new Resvg(socialPreviewSvg(charter, text, colors), {
		font: { loadSystemFonts: false },
		logLevel: "off",
	});
	return new Uint8Array(resvg.render().asPng());
}
