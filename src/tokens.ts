// Accent colors, read from the bundled bartleby.css, which holds the design
// tokens. INK and the lists of accent names in the help, the CSS's usage
// comment, and the site demo are copies. test/tokens.test.ts checks them
// against it, except the demo's, which test/website/page.test.ts checks. The
// icon generator only sees the hex color.
import { readAsset } from "./paths.js";

/** The letter's color on every icon, the same in both themes. bartleby.css calls it --accent-ink. */
export const INK = "#1f1e1c";

/** Below this contrast with the fill, Bartleby warns that the letter is hard to read. */
export const MIN_CONTRAST = 4.5;

export interface Accent {
	/** An accent name such as "moss", or the hex color as given. */
	setting: string;
	/** The fill color, as lowercase #rrggbb. */
	fill: string;
}

/**
 * Each accent's soft tone, in the order bartleby.css lists them, such as
 * blue → #6fa0d8. Read from the `--<name>-soft` custom properties.
 */
export async function accentTones(): Promise<Map<string, string>> {
	const css = (await readAsset("bartleby.css")).toString("utf8");
	const tones = new Map<string, string>();
	for (const [, name, hex] of css.matchAll(
		/--([a-z]+)-soft:\s*(#[0-9a-f]{3,6})\s*;/gi,
	)) {
		const fill = name && hex && normalizeHex(hex);
		if (name && fill && !tones.has(name)) tones.set(name.toLowerCase(), fill);
	}
	return tones;
}

/** The dark theme's colors, which the social preview uses. */
export interface DarkColors {
	paper: string;
	ink: string;
	muted: string;
	/** Each accent's link color, such as blue → #8fbceb. */
	links: Map<string, string>;
}

/**
 * The dark theme's paper, ink, muted ink, and accent link colors, read from
 * the second color in each `--<name>: light-dark(light, dark)` in bartleby.css.
 */
export async function darkColors(): Promise<DarkColors> {
	const css = (await readAsset("bartleby.css")).toString("utf8");
	const dark = (name: string): string => {
		const match = new RegExp(
			`--${name}:\\s*light-dark\\(\\s*#[0-9a-f]{3,6}\\s*,\\s*(#[0-9a-f]{3,6})\\s*\\)`,
			"i",
		).exec(css);
		const hex = match?.[1] && normalizeHex(match[1]);
		if (!hex)
			throw new Error(`bartleby.css has no light-dark() colors for --${name}.`);
		return hex;
	};
	const links = new Map<string, string>();
	for (const name of (await accentTones()).keys()) links.set(name, dark(name));
	return {
		paper: dark("paper"),
		ink: dark("ink"),
		muted: dark("ink-muted"),
		links,
	};
}

/** "#ABC", "abc", or "#aabbcc" as "#aabbcc"; undefined if it isn't a hex color. */
export function normalizeHex(value: string): string | undefined {
	const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
	const digits = match?.[1]?.toLowerCase();
	if (!digits) return undefined;
	const full =
		digits.length === 3
			? [...digits].map((digit) => digit + digit).join("")
			: digits;
	return `#${full}`;
}

/** An accent name or a hex color as an Accent, or undefined if it's neither. */
export function resolveAccent(
	value: string,
	tones: Map<string, string>,
): Accent | undefined {
	const name = value.trim().toLowerCase();
	const tone = tones.get(name);
	if (tone) return { setting: name, fill: tone };
	const hex = normalizeHex(value);
	return hex ? { setting: hex, fill: hex } : undefined;
}

/** WCAG relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
	const channels = [1, 3, 5].map((start) => {
		const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	const [r = 0, g = 0, b = 0] = channels;
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two #rrggbb colors, from 1 to 21. */
export function contrastRatio(a: string, b: string): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}
