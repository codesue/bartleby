// Keeps docs/styles.md and copy-buttons.js in step with the names in bartleby.css.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { packageRoot, readAsset } from "../src/paths.js";

const css = (await readAsset("bartleby.css"))
	.toString("utf8")
	.replace(/\/\*[\s\S]*?\*\//g, "");
const guide = await readFile(`${packageRoot}/docs/styles.md`, "utf8");

/** Each different match of the pattern's first group, sorted. */
function names(text: string, pattern: RegExp): string[] {
	const found = [...text.matchAll(pattern)].map(([, name = ""]) => name);
	return [...new Set(found)].sort();
}

describe("docs/styles.md", () => {
	const tables = guide
		.split("\n")
		.filter((line) => line.startsWith("| `") || line.includes("| `--"))
		.join("\n");

	it("lists every class and data attribute, and no others", () => {
		const classes = names(css, /\.([a-z][a-z-]*)/g);
		const attributes = names(css, /\[(data-[a-z-]+)/g);
		expect(names(tables, /^\| `([a-z][a-z-]*)` \|/gm)).toEqual(
			[...classes, ...attributes].sort(),
		);
	});

	it("lists every custom property that :root sets, and no others", () => {
		const roots = css.match(/^\t?:root \{[\s\S]*?\}/gm)?.join("\n") ?? "";
		expect(names(tables, /`(--[a-z0-9-]+)`/g)).toEqual(
			names(roots, /^\t+(--[a-z0-9-]+):/gm),
		);
	});
});

describe("copy-buttons.js", () => {
	it("makes a box that bartleby.css styles", async () => {
		const script = (await readAsset("copy-buttons.js")).toString("utf8");
		const [, box] = /className = "([a-z-]+)"/.exec(script) ?? [];
		const [, firstLine] = /setProperty\("(--[a-z-]+)"/.exec(script) ?? [];
		expect(css).toContain(`.${box} > button {`);
		expect(css).toContain(`var(${firstLine}, 0ch)`);
	});
});
