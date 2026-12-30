// Draws a project's icon: its initial in Charter Regular on a rounded square.
// It takes a hex color and knows nothing about the CSS. The letter is a path
// read from the bundled font, so the SVG and PNGs need no installed fonts.
import { Resvg } from "@resvg/resvg-js";
import opentype, { type Font } from "opentype.js";
import { readAsset } from "./paths.js";
import { INK } from "./tokens.js";

/** The square is 100 units wide; the letter's font size is 0.7 of that. */
const SIZE = 100;
const FONT_SIZE = 70;
/** Corners at 22% of the width. */
const RADIUS = 22;
export const PNG_SIZES = { favicon: 32, appleTouch: 180 } as const;

export interface IconFiles {
	svg: string;
	/** 32px fallback for browsers without SVG favicons. */
	faviconPng: Uint8Array;
	/** 180px icon for iPhone and iPad home screens. */
	appleTouchPng: Uint8Array;
}

let charter: Promise<Font> | undefined;

/** The bundled Charter Regular, read once. */
export function loadCharter(): Promise<Font> {
	charter ??= readAsset("fonts", "Charter-Regular.otf").then((bytes) =>
		opentype.parse(new Uint8Array(bytes).buffer),
	);
	return charter;
}

/**
 * The initial as one letter, capitalized where it has a one-letter capital:
 * "b" becomes "B" and "e" with a combining accent becomes "É", while "ß",
 * whose capital is "SS", stays as it is. Undefined if it isn't one letter.
 */
export function toInitial(value: string): string | undefined {
	const letter = value.trim().normalize("NFC");
	if (!/^\p{L}$/u.test(letter)) return undefined;
	const capital = letter.toUpperCase();
	return /^\p{L}$/u.test(capital) ? capital : letter;
}

/**
 * The letter as SVG path data, sized to FONT_SIZE. Its outline is centered
 * left to right, and the band from the baseline to the top of the capitals is
 * centered top to bottom, so a Q's tail hangs below the middle.
 */
function letterPath(font: Font, initial: string): string {
	const glyph = font.charToGlyph(initial);
	const box = glyph.getPath(0, 0, FONT_SIZE).getBoundingBox();
	const capHeight =
		((font.tables.os2?.sCapHeight ?? 0) / font.unitsPerEm) * FONT_SIZE ||
		-box.y1;
	const x = SIZE / 2 - (box.x1 + box.x2) / 2;
	const baseline = SIZE / 2 + capHeight / 2;
	// Keeps toPathData from turning the path upside down, because getPath has
	// already turned the font's upward y axis into SVG's downward one.
	return glyph
		.getPath(x, baseline, FONT_SIZE)
		.toPathData({ decimalPlaces: 2, flipY: false });
}

export function iconSvg(font: Font, initial: string, fill: string): string {
	return [
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">`,
		`  <rect width="${SIZE}" height="${SIZE}" rx="${RADIUS}" fill="${fill}"/>`,
		`  <path d="${letterPath(font, initial)}" fill="${INK}"/>`,
		"</svg>",
		"",
	].join("\n");
}

function renderPng(svg: string, width: number): Uint8Array {
	const resvg = new Resvg(svg, {
		fitTo: { mode: "width", value: width },
		font: { loadSystemFonts: false },
		logLevel: "off",
	});
	return new Uint8Array(resvg.render().asPng());
}

/**
 * The icon's three files. The caller checks that the initial is one letter
 * and that Charter has it.
 */
export function drawIcon(font: Font, initial: string, fill: string): IconFiles {
	const svg = iconSvg(font, initial, fill);
	return {
		svg,
		faviconPng: renderPng(svg, PNG_SIZES.favicon),
		appleTouchPng: renderPng(svg, PNG_SIZES.appleTouch),
	};
}
