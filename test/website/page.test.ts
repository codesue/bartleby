// Checks that Bartleby's page and docs build, and that the page's lists of
// commands and accents are complete.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildProgram } from "../../src/cli.js";
import { packageRoot } from "../../src/paths.js";
import { accentTones } from "../../src/tokens.js";
import { FakePrompter, tempDir } from "../helpers.js";
import { buildWebsite } from "./build.js";

const script = await readFile(path.join(packageRoot, "site/demo.js"), "utf8");

describe("Bartleby's page", () => {
	it("builds, with its docs and no broken links", async () => {
		await buildWebsite();
	});

	it("lists every command, and everything that add can add", async () => {
		const program = buildProgram({
			cwd: await tempDir(),
			prompter: new FakePrompter({}, false),
			stdout: { write: () => true },
			stderr: { write: () => true },
			now: new Date(),
		});
		// The first word after bartleby, and its description in the list.
		const listed = new Map(
			[
				...script.matchAll(
					/command: "bartleby (\w+)[^"]*",\s*does: "([^"]*)"/g,
				),
			].map(([, name = "", does = ""]) => [name, does]),
		);
		const names = program.commands.map((command) => command.name());
		expect([...listed.keys()].sort()).toEqual(names.sort());

		const add = program.commands.find((command) => command.name() === "add");
		for (const thing of add?.commands ?? [])
			expect(listed.get("add")).toContain(thing.name());
	});

	it("lists every accent", async () => {
		const names = /const ACCENT_NAMES = (\[.*\]);/.exec(script)?.[1];
		expect(JSON.parse(names ?? "null")).toEqual([
			...(await accentTones()).keys(),
		]);
	});
});
