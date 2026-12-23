import { describe, expect, it } from "vitest";
import { compareHeadings } from "../src/headings.js";

const template = "# Demo\n\n## Install\n\n## Usage\n\n## Contributing\n";
const compare = (...headings: string[]) =>
	compareHeadings(headings.map((h) => `## ${h}\n`).join("\n"), template);

describe("compareHeadings", () => {
	it("ignores extra sections, order, capitals, and emoji", () => {
		expect(
			compare("Quickstart", "\u{1F680} usage", "INSTALL", "Contributing"),
		).toEqual([]);
	});

	it("says which sections are missing or have another name", () => {
		expect(compare("Installation", "Contributors")).toEqual([
			{ heading: "Install", called: "Installation" },
			{ heading: "Usage", called: undefined },
			{ heading: "Contributing", called: undefined },
		]);
	});

	it("doesn't mention another name when the section is there too", () => {
		expect(compare("Install", "Installation", "Usage", "Contributing")).toEqual(
			[],
		);
	});

	it("ignores a heading in a code block", () => {
		expect(compareHeadings("```md\n## Install\n```\n", "## Install\n")).toEqual(
			[{ heading: "Install", called: undefined }],
		);
	});
});
