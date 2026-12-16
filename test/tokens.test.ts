import { describe, expect, it } from "vitest";
import { readAsset } from "../src/paths.js";
import {
	accentTones,
	contrastRatio,
	INK,
	normalizeHex,
	resolveAccent,
} from "../src/tokens.js";

const css = (await readAsset("bartleby.css")).toString("utf8");
const tones = await accentTones();

/** A token's light and dark colors, from `--name: light-dark(#light, #dark);`. */
function themeColors(name: string): { light: string; dark: string } {
	const match = new RegExp(
		`--${name}:\\s*light-dark\\((#[0-9a-f]{6}),\\s*(#[0-9a-f]{6})\\)`,
		"i",
	).exec(css);
	if (!match?.[1] || !match[2])
		throw new Error(`bartleby.css has no light-dark() colors for --${name}`);
	return { light: match[1], dark: match[2] };
}

describe("accentTones", () => {
	it("reads the five accents and their soft tones from bartleby.css", () => {
		expect(Object.fromEntries(tones)).toEqual({
			blue: "#6fa0d8",
			coral: "#f08a6c",
			moss: "#8db872",
			teal: "#5fb8a8",
			plum: "#b88bc9",
		});
	});

	it("matches the accents the CSS lets a page pick", () => {
		const selectable = [...css.matchAll(/\[data-accent="([a-z]+)"\]/g)].map(
			([, name]) => name,
		);
		expect(selectable).toEqual([...tones.keys()]);
	});

	it("gives every accent at least 6.0:1 contrast with the letter", () => {
		for (const fill of tones.values())
			expect(contrastRatio(INK, fill)).toBeGreaterThanOrEqual(6);
	});
});

describe("INK", () => {
	it("is bartleby.css's --accent-ink", () => {
		const accentInk = /--accent-ink:\s*(#[0-9a-f]{6})\s*;/i.exec(css)?.[1];
		expect(accentInk?.toLowerCase()).toBe(INK);
	});
});

describe("text colors in bartleby.css", () => {
	const text = ["ink", "ink-muted", ...tones.keys()];
	const backgrounds = ["paper", "surface"];

	it.each(text)(
		"--%s passes AA on paper and surface in both themes",
		(name) => {
			const color = themeColors(name);
			for (const background of backgrounds.map(themeColors)) {
				expect(
					contrastRatio(color.light, background.light),
				).toBeGreaterThanOrEqual(4.5);
				expect(
					contrastRatio(color.dark, background.dark),
				).toBeGreaterThanOrEqual(4.5);
			}
		},
	);
});

describe("normalizeHex", () => {
	it.each([
		["#8DB872", "#8db872"],
		["8db872", "#8db872"],
		["#abc", "#aabbcc"],
		[" fff ", "#ffffff"],
	])("reads %j as %s", (value, hex) => {
		expect(normalizeHex(value)).toBe(hex);
	});

	it.each(["", "#12", "#1234", "#ggg000", "moss", "#8db8721"])(
		"rejects %j",
		(value) => {
			expect(normalizeHex(value)).toBeUndefined();
		},
	);
});

describe("resolveAccent", () => {
	it("turns a name into its soft tone and keeps the name as the setting", () => {
		expect(resolveAccent("Moss", tones)).toEqual({
			setting: "moss",
			fill: "#8db872",
		});
	});

	it("uses a hex color as given", () => {
		expect(resolveAccent("#ABC", tones)).toEqual({
			setting: "#aabbcc",
			fill: "#aabbcc",
		});
	});

	it("returns nothing for anything else", () => {
		expect(resolveAccent("sealing wax", tones)).toBeUndefined();
	});
});

describe("contrastRatio", () => {
	it("is 21 for black on white and 1 for a color on itself", () => {
		expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
		expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
		expect(contrastRatio(INK, INK)).toBe(1);
	});
});
