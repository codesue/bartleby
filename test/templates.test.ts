// Renders every template with sample values. Each one must have a sample, match
// its snapshot in test/snapshots/, be in Biome's format and pass the Markdown rules.
import { readdir } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { templatePath } from "../src/paths.js";
import { render } from "../src/templates.js";
import { biomeFormat, markdownProblems } from "./markdown.js";

/** Sample values for each template, and the snapshot file it's compared with. */
const samples: Record<string, { values: object; snapshot: string }> = {
	"readme/README.md.njk": {
		values: {
			name: "Bartleby",
			tagline: "A copy clerk for your projects.",
			summary:
				"Bartleby sets up new projects with the same README, styles and favicon, so each one looks and sounds like yours from the first commit.",
			year: 2026,
		},
		snapshot: "snapshots/readme/README.md",
	},
};

async function templates(): Promise<string[]> {
	const entries = await readdir(templatePath(), { recursive: true });
	return entries
		.map((entry) => entry.split("\\").join("/"))
		.filter((entry) => entry.endsWith(".njk"))
		.sort();
}

describe("templates", () => {
	it("each have sample values", async () => {
		expect(await templates()).toEqual(Object.keys(samples).sort());
	});

	describe.each(Object.entries(samples))("%s", (name, { values, snapshot }) => {
		it("matches its snapshot", async () => {
			await expect(await render(name, { ...values })).toMatchFileSnapshot(
				snapshot,
			);
		});

		it("is already in Biome's format", async () => {
			const text = await render(name, { ...values });
			const file = path.basename(name, ".njk");
			expect(biomeFormat(file, text)).toBe(text);
		});

		it("passes the Markdown rules", async () => {
			const text = await render(name, { ...values });
			expect(await markdownProblems(name, text)).toEqual([]);
		});

		it("fails when a value is missing", async () => {
			await expect(render(name, {})).rejects.toThrow(/undefined/);
		});
	});
});
