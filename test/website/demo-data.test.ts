// Checks that the Try it demo on Bartleby's page matches the real commands.
// scripts/demo-data.ts records what bartleby init and bartleby add icon print
// and write into site/demo-data.js, which the demo reads. This fails when a
// template or message has changed since then.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { DEMO_FILE, demoData, demoScript } from "../../scripts/demo-data.js";
import { run } from "../../src/cli.js";

describe("site/demo-data.js", () => {
	// Runs about 60 commands, so it gets longer than the usual 5 seconds.
	it("matches what the commands print and write", {
		timeout: 15_000,
	}, async () => {
		const committed = await readFile(DEMO_FILE, "utf8");
		const current = demoScript(await demoData(run));
		expect(
			current,
			"site/demo-data.js is out of date. Run npm run demo:record to update it, then commit it.",
		).toBe(committed);
	});
});
