import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";
import {
	drawIcon,
	iconSvg,
	loadCharter,
	PNG_SIZES,
	toInitial,
} from "../src/icon.js";

const font = await loadCharter();
const blue = "#6fa0d8";

/**
 * A PNG's size, from its header, and its RGBA pixels. resvg decodes it by
 * drawing it at full size in an SVG.
 */
function readPng(png: Uint8Array) {
	const bytes = Buffer.from(png);
	const width = bytes.readUInt32BE(16);
	const height = bytes.readUInt32BE(20);
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
		`<image href="data:image/png;base64,${bytes.toString("base64")}" width="${width}" height="${height}"/></svg>`;
	const { pixels } = new Resvg(svg).render();
	const pixel = (x: number, y: number) => {
		const at = (y * width + x) * 4;
		return [...pixels.subarray(at, at + 4)];
	};
	return { width, height, pixel };
}

/** The y coordinates in an SVG path's data, read pairwise from its numbers. */
function pathYs(svg: string): number[] {
	const d = svg.match(/<path d="([^"]+)"/)?.[1] ?? "";
	const numbers = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
	return numbers.filter((_, index) => index % 2 === 1);
}

describe("iconSvg", () => {
	const svg = iconSvg(font, "B", blue);

	it("is an SVG resvg can read, 100 units square", () => {
		const parsed = new Resvg(svg);
		expect([parsed.width, parsed.height]).toEqual([100, 100]);
		expect(svg).toContain('viewBox="0 0 100 100"');
	});

	it("has rounded corners, the given fill, and the ink-colored letter", () => {
		expect(svg).toMatch(/<rect [^>]*rx="22" fill="#6fa0d8"\/>/);
		expect(svg).toMatch(/<path d="[^"]+" fill="#1f1e1c"\/>/i);
	});

	it("draws the letter as a path, never as text", () => {
		expect(svg).toContain("<path");
		expect(svg).not.toContain("<text");
	});

	it("matches its snapshot", async () => {
		await expect(svg).toMatchFileSnapshot("snapshots/icon/favicon.svg");
	});

	// Charter's capitals are 671/1000 of the font size, 70 units here.
	const capHeight = 0.671 * 70;

	it("centers the band from the baseline to the top of the capitals", () => {
		const ys = pathYs(iconSvg(font, "B", blue));
		expect(Math.min(...ys)).toBeCloseTo(50 - capHeight / 2, 1);
		expect(Math.max(...ys)).toBeCloseTo(50 + capHeight / 2, 1);
	});

	it("draws the letter upright, so Q's tail hangs below the baseline", () => {
		const ys = pathYs(iconSvg(font, "Q", blue));
		// Round letters rise a little above the capitals' line; the tail doesn't.
		expect(Math.min(...ys)).toBeGreaterThan(50 - capHeight / 2 - 2);
		expect(Math.max(...ys)).toBeGreaterThan(50 + capHeight / 2 + 5);
	});

	it("centers the letter's outline left to right", () => {
		const d = iconSvg(font, "W", blue).match(/<path d="([^"]+)"/)?.[1] ?? "";
		const xs = (d.match(/-?\d+(?:\.\d+)?/g) ?? [])
			.map(Number)
			.filter((_, index) => index % 2 === 0);
		expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(50, 0);
	});
});

describe("drawIcon", () => {
	const icon = drawIcon(font, "B", blue);

	it.each([
		["faviconPng", PNG_SIZES.favicon],
		["appleTouchPng", PNG_SIZES.appleTouch],
	] as const)("renders %s at %ipx", (file, size) => {
		const image = readPng(icon[file]);
		expect([image.width, image.height]).toEqual([size, size]);
		// Rounded corners leave the corner pixels transparent.
		for (const [x, y] of [
			[0, 0],
			[size - 1, 0],
			[0, size - 1],
			[size - 1, size - 1],
		] as const)
			expect(image.pixel(x, y)[3]).toBe(0);
		// The middle of the left edge, clear of the letter, is the fill.
		expect(image.pixel(Math.round(size * 0.12), size / 2)).toEqual([
			0x6f, 0xa0, 0xd8, 255,
		]);
	});

	it("gives the same bytes for the same inputs", () => {
		const again = drawIcon(font, "B", blue);
		expect(again.svg).toBe(icon.svg);
		expect(Buffer.from(again.faviconPng)).toEqual(Buffer.from(icon.faviconPng));
		expect(Buffer.from(again.appleTouchPng)).toEqual(
			Buffer.from(icon.appleTouchPng),
		);
	});
});

describe("toInitial", () => {
	it.each([
		["B", "B"],
		["b", "B"],
		["é", "É"],
		[" q ", "Q"],
		["ж", "Ж"],
		// ß's capital is SS, two letters, so it stays as it is.
		["ß", "ß"],
		// Hebrew has no capitals.
		["א", "א"],
		// E followed by a combining acute accent.
		["E\u0301", "É"],
	])("writes %j as %s", (value, initial) => {
		expect(toInitial(value)).toBe(initial);
	});

	it.each(["", "AB", "1", "&", " "])("rejects %j", (value) => {
		expect(toInitial(value)).toBeUndefined();
	});

	it("knows which letters Charter has", () => {
		expect(font.hasChar("É")).toBe(true);
		expect(font.hasChar("Ж")).toBe(false);
	});
});
