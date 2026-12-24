// Checks that Bartleby's own page has everything site/demo.js needs, once
// scripts/add-widgets.ts has put the widgets in.
import { cp, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { addWidgets, readWidgets } from "../scripts/add-widgets.js";
import { packageRoot } from "../src/paths.js";
import { cli, tempDir } from "./helpers.js";

describe("addWidgets", () => {
	it("gives demo.js every element it looks up by id", async () => {
		const cwd = await tempDir();
		for (const name of ["site", "bartleby.toml", "package.json"])
			await cp(path.join(packageRoot, name), path.join(cwd, name), {
				recursive: true,
			});
		expect((await cli(["build", "site"], { cwd })).code).toBe(0);
		const built = await readFile(path.join(cwd, "_site/index.html"), "utf8");
		const page = addWidgets(built, await readWidgets());

		const script = await readFile(path.join(cwd, "site/demo.js"), "utf8");
		const wanted = [...script.matchAll(/"#([a-z][\w-]*)/g)].map(([, id]) => id);
		expect(wanted).toContain("flags");
		// demo.js makes a few elements itself, such as the terminal's last line.
		const missing = wanted.filter(
			(id) => !page.includes(`id="${id}"`) && !script.includes(`id="${id}"`),
		);
		expect(missing).toEqual([]);
	});

	it("fails when the markers and the widgets don't match", () => {
		const widgets = new Map([["demo", "<p>Demo</p>"]]);
		const marker = '<div class="wide" data-widget="demo"></div>';
		expect(addWidgets(marker, widgets)).toBe("<p>Demo</p>");
		expect(() => addWidgets("", widgets)).toThrow("no marker for");
		expect(() => addWidgets(marker + marker, widgets)).toThrow("two markers");
		expect(() => addWidgets('<div data-widget="dmeo"></div>', widgets)).toThrow(
			"no scripts/widgets/dmeo.html",
		);
	});
});
