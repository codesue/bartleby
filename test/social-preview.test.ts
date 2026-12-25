import { describe, expect, it } from "vitest";
import { loadCharter } from "../src/icon.js";
import {
	cutsTagline,
	missingCharacters,
	type SocialPreviewText,
	shownAddress,
	socialPreviewSvg,
} from "../src/social-preview.js";

const charter = await loadCharter();

/** A color for each part, so the paths for each can be told apart. */
const colors = {
	paper: "#000000",
	ink: "#000001",
	muted: "#000002",
	link: "#000003",
};

const text: SocialPreviewText = {
	name: "Lantern",
	tagline: "A quiet reader for your RSS feeds.",
	address: "you.github.io/lantern",
};

/** How many paths are drawn in `color`. Text in Charter alone is one path a line. */
function linesIn(svg: string, color: string): number {
	return svg.split(`fill="${color}"/>`).length - 1;
}

/** The x coordinates in the paths drawn in `color`. */
function xs(svg: string, color: string): number[] {
	const paths = [
		...svg.matchAll(new RegExp(`<path d="([^"]+)" fill="${color}"`, "g")),
	];
	return paths.flatMap(([, d]) =>
		(d?.match(/-?\d+(?:\.\d+)?/g) ?? [])
			.map(Number)
			.filter((_, index) => index % 2 === 0),
	);
}

describe("shownAddress", () => {
	it.each([
		["https://you.github.io/lantern/", "you.github.io/lantern"],
		["https://lantern.example/", "lantern.example"],
		["http://example.com/a/index.html", "example.com/a/index.html"],
	])("shows %j as %j", (url, shown) => {
		expect(shownAddress(url)).toBe(shown);
	});
});

describe("missingCharacters", () => {
	it("lists each character Charter lacks once, in order, and skips spaces", () => {
		expect(
			missingCharacters(charter, ["Łódź", "Café über ź", "日本 日"]),
		).toEqual(["ź", "日", "本"]);
	});

	it("finds nothing missing in Swedish or Italian", () => {
		expect(missingCharacters(charter, ["Åsa åker", "Perché è così"])).toEqual(
			[],
		);
	});
});

describe("cutsTagline", () => {
	it("is true only for a tagline that takes more than three lines", () => {
		const fits =
			"A quiet place to keep every project you make, with its releases, checks, drafts, and a list of icons";
		expect(fits).toHaveLength(100);
		expect(cutsTagline(charter, fits)).toBe(false);
		expect(
			cutsTagline(charter, `${fits}, and which ones you meant to finish.`),
		).toBe(true);
	});
});

describe("socialPreviewSvg", () => {
	it("draws the name, a tagline line, and the address", () => {
		const svg = socialPreviewSvg(charter, text, colors);
		expect(svg).toContain('width="1200" height="630"');
		expect(svg).toContain('<rect width="1200" height="630" fill="#000000"/>');
		expect(linesIn(svg, colors.ink)).toBe(1);
		expect(linesIn(svg, colors.muted)).toBe(1);
		expect(linesIn(svg, colors.link)).toBe(1);
	});

	it("wraps a long tagline to three lines at most, inside the text column", () => {
		const tagline = Array(30).fill("words").join(" ");
		const svg = socialPreviewSvg(charter, { ...text, tagline }, colors);
		expect(linesIn(svg, colors.muted)).toBe(3);
		expect(Math.max(...xs(svg, colors.muted))).toBeLessThanOrEqual(88 + 720);
	});

	it("shortens a long tagline after a whole word", () => {
		const tagline = Array(30).fill("wonderful").join(" ");
		const svg = socialPreviewSvg(charter, { ...text, tagline }, colors);
		const lastLine = charter
			.getPath("wonderful wonderful wonderful…", 88, 444, 38)
			.toPathData({ decimalPlaces: 2, flipY: false });
		expect(svg).toContain(`d="${lastLine}"`);
	});

	it("shrinks a long name to fit, and shortens one that still doesn't", () => {
		const long = socialPreviewSvg(
			charter,
			{ ...text, name: "Lanterns and Lamplighters" },
			colors,
		);
		expect(Math.max(...xs(long, colors.ink))).toBeLessThanOrEqual(88 + 720);
		const longer = socialPreviewSvg(
			charter,
			{ ...text, name: Array(10).fill("Lantern").join(" ") },
			colors,
		);
		expect(Math.max(...xs(longer, colors.ink))).toBeLessThanOrEqual(88 + 720);
	});

	it("leaves out characters Charter doesn't have, closing up the space", () => {
		const svg = socialPreviewSvg(charter, { ...text, tagline: "日本" }, colors);
		expect(linesIn(svg, colors.muted)).toBe(0);
		expect(linesIn(svg, colors.ink)).toBe(1);
	});

	it("breaks a word wider than the text column", () => {
		const svg = socialPreviewSvg(
			charter,
			{ ...text, tagline: "x".repeat(200) },
			colors,
		);
		expect(linesIn(svg, colors.muted)).toBe(3);
		expect(Math.max(...xs(svg, colors.muted))).toBeLessThanOrEqual(88 + 720);
	});
});
