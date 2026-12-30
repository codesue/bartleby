// Checks that Bartleby's page has everything site/demo.js needs, that the
// lists of commands and accents there are complete, and that its docs build.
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
	it("gives demo.js every element it looks up by id", async () => {
		const cwd = await buildWebsite();
		const page = await readFile(path.join(cwd, "_site/index.html"), "utf8");

		const wanted = [...script.matchAll(/"#([a-z][\w-]*)/g)].map(([, id]) => id);
		expect(wanted).toContain("flags");
		// demo.js makes a few elements itself, such as the terminal's last line.
		const missing = wanted.filter(
			(id) => !page.includes(`id="${id}"`) && !script.includes(`id="${id}"`),
		);
		expect(missing).toEqual([]);
	});

	it("lists every command, and everything that add can add", async () => {
		const program = buildProgram({
			cwd: await tempDir(),
			prompter: new FakePrompter({}, false),
			stdout: { write: () => true },
			stderr: { write: () => true },
			now: new Date(),
		});
		// The first word after bartleby, and what the list says it does.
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
