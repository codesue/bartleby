import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { help, listWords } from "../src/messages.js";
import { packageRoot, readAsset } from "../src/paths.js";
import {
	accentTones,
	contrastRatio,
	darkColors,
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

	it("matches every list of accent names", async () => {
		const names = [...tones.keys()];
		expect(help.add.icon.accent).toContain(`(${listWords(names, "or")})`);
		const usage = /pick an accent: (.*)/.exec(css)?.[1];
		expect(usage?.replace(" (default)", "")).toBe(names.join(", "));
		const demo = await readFile(path.join(packageRoot, "site/demo.js"), "utf8");
		const demoNames = /const ACCENT_NAMES = (\[.*\]);/.exec(demo)?.[1];
		expect(JSON.parse(demoNames ?? "null")).toEqual(names);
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

describe("captions in bartleby.css", () => {
	/** The declarations of the one rule with exactly this selector. */
	const rule = (selector: string) => {
		const rules = css.split("\n}\n").filter((text) => {
			return text.split("\n").includes(`${selector} {`);
		});
		expect(rules).toHaveLength(1);
		return rules[0]?.split(`${selector} {\n`)[1];
	};

	it("look the same in every figure, and are centered only in a wide one", () => {
		const caption = rule("figcaption");
		expect(caption).toContain("margin-block: var(--space-3) 0;");
		expect(caption).toContain("font-size: var(--text-small);");
		expect(caption).toContain("font-style: italic;");
		expect(caption).toContain("color: var(--ink-muted);");
		expect(caption).not.toContain("text-align");
		expect(rule(".wide figcaption")).toContain("text-align: center;");
	});
});

describe("a page's own names and lists in bartleby.css", () => {
	it("styles .retired only on the aside that bartleby retire writes", () => {
		const selectors = css.match(/^.*\.retired.*$/gm);
		expect(selectors).toEqual([
			"aside.retired {",
			"aside.retired p {",
			"aside.retired strong {",
		]);
	});

	it("spaces list items only in a page's text, not in a menu", () => {
		const selectors = css.match(/^.*\bli \+ li.*$/gm);
		expect(selectors).toEqual([
			":where(.section-body :is(ul, ol):not([class]) > li + li) {",
		]);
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

describe("--control-size", () => {
	it("is 44px, and sets the height of buttons and fields", () => {
		expect(css).toContain("--control-size: 44px;");
		// A Copy button is the exception, because it's about as tall as a line of code.
		// The last one is the page's height, not a control's.
		expect(css.match(/min-block-size: .*;/g)).toEqual([
			"min-block-size: var(--control-size);",
			"min-block-size: var(--control-size);",
			"min-block-size: 0;",
			"min-block-size: 100dvh;",
		]);
	});
});

describe("darkColors", () => {
	it("reads the dark theme's paper, ink, and link colors from bartleby.css", async () => {
		const dark = await darkColors();
		expect(dark.paper).toBe(themeColors("paper").dark);
		expect(dark.ink).toBe(themeColors("ink").dark);
		expect(dark.muted).toBe(themeColors("ink-muted").dark);
		expect(Object.fromEntries(dark.links)).toEqual(
			Object.fromEntries(
				[...tones.keys()].map((name) => [name, themeColors(name).dark]),
			),
		);
	});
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
