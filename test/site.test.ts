import { describe, expect, it } from "vitest";
import { parsePage } from "../src/site.js";

describe("parsePage", () => {
	it("gives sections with the same label their own ids", () => {
		const page = parsePage("# Demo\n\n## Notes\n\nOne.\n\n## Notes\n\nTwo.\n");
		expect(page?.sections.map((section) => section.id)).toEqual([
			"notes",
			"notes-2",
		]);
	});

	it.each([
		["# `demo` by [Ada](https://ada.example) \\*new\\*", "demo by Ada *new*"],
		["# ![Demo](logo.svg)", "Demo"],
	])("reads the title of %j as %j", (heading, title) => {
		expect(parsePage(`${heading}\n`)?.title).toBe(title);
	});

	it("keeps HTML between two comments, and leaves out comments on their own", () => {
		const kept = "<!-- a --><b>Demo</b><!-- b -->";
		const page = parsePage(`# Demo\n\n${kept}\n\n<!-- c --><!-- d -->\n`);
		expect(page?.intro).toEqual([{ html: kept, wide: false }]);
	});

	it("leaves out a section inside a comment", () => {
		const page = parsePage(
			"# Demo\n\n## Usage\n\nRun it.\n\n<!--\n## Writing\n\nPosts.\n\n<ul>\n<li>One</li>\n</ul>\n-->\n",
		);
		expect(page?.sections).toEqual([
			{
				id: "usage",
				label: "Usage",
				parts: [{ html: "<p>Run it.</p>", wide: false }],
			},
		]);
	});
});
