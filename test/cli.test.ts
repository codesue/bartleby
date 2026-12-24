import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../src/paths.js";
import { FIRST_VERSION } from "../src/versions.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "./helpers.js";

describe("bartleby", () => {
	it("prints its version", async () => {
		const result = await cli(["--version"], { cwd: await tempDir() });
		expect(result).toEqual({
			code: 0,
			stdout: `${packageVersion()}\n`,
			stderr: "",
		});
	});

	it("prints help with exit code 0", async () => {
		const result = await cli(["--help"], { cwd: await tempDir() });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("A copy clerk for your projects.");
		expect(result.stdout).toContain("add");
	});

	it("lists each command on one line in its help", async () => {
		const { stdout } = await cli(["--help"], { cwd: await tempDir() });
		const list = /\nCommands:\n(.+?)\n\n/s.exec(stdout)?.[1] ?? "";
		const commands = list
			.split("\n")
			.map((line) => /^ {2}(\w+).* {2}\S.*\.$/.exec(line)?.[1]);
		expect(commands).toEqual([
			"new",
			"init",
			"add",
			"build",
			"draft",
			"release",
			"retire",
			"check",
			"update",
		]);
	});

	it.each([
		["help", ["--help"]],
		["help add", ["add", "--help"]],
		["help draft post note", ["draft", "post", "note", "--help"]],
		["help new demo", ["new", "--help"]],
	])("shows the same help for bartleby %s as for %j", async (words, flag) => {
		const cwd = await tempDir();
		const result = await cli(words.split(" "), { cwd });
		expect(result).toEqual(await cli(flag, { cwd }));
		expect(result.code).toBe(0);
		expect(await snapshotTree(cwd)).toEqual(new Map());
	});

	it.each(["help add scrivener", "add scrivener --help", "add scrivener -h"])(
		"uses exit code 2 for bartleby %s, a command it doesn't have",
		async (words) => {
			const cwd = await tempDir();
			expect(await cli(words.split(" "), { cwd })).toEqual({
				code: 2,
				stdout: "",
				stderr:
					"Could not run bartleby add scrivener: scrivener isn't one of styles, readme, icon, changelog, github, or site.\nPick one of those.\n",
			});
		},
	);

	it("says in new's help which version a project starts at", async () => {
		const result = await cli(["new", "--help"], { cwd: await tempDir() });
		const help = result.stdout.replace(/\s+/g, " ");
		expect(help).toContain(`The project starts at version ${FIRST_VERSION}.`);
	});

	it("uses exit code 2 for an unknown option", async () => {
		const result = await cli(["add", "styles", "--nope"], {
			cwd: await tempDir(),
		});
		expect(result.code).toBe(2);
		expect(result.stderr).toContain(
			"Could not use --nope: bartleby add styles doesn't take it.\nLeave out --nope.\n",
		);
	});

	it.each([
		[
			"a flag with a similar name",
			["new", "--dryrun"],
			"Could not use --dryrun: bartleby new doesn't take it.\nDid you mean --dry-run?\n",
		],
		[
			"--force on new, which never replaces a file",
			["new", "demo", "--force"],
			"Could not use --force: bartleby new doesn't take it.\nLeave out --force.\n",
		],
		[
			"the commands it has",
			["add", "scrivener"],
			"Could not run bartleby add scrivener: scrivener isn't one of styles, readme, icon, changelog, github, or site.\n",
		],
		[
			"how to pass a value",
			["add", "icon", "--initial"],
			"Missing a value for --initial: nothing comes after it.\nPut the value right after the flag, as in --initial <letter>.\n",
		],
		[
			"how to quote a color, which a shell drops after an unquoted #",
			["add", "icon", "--initial", "L", "--accent"],
			"Missing a value for --accent: nothing comes after it.\nPut the value right after the flag, as in --accent <name-or-hex>. In a shell, quote a color that starts with #, as in --accent '#8db872'.\n",
		],
		[
			"how to quote a value with spaces",
			["draft", "post", "note", "--title", "My", "Post"],
			'Could not use "Post": bartleby draft post note takes no arguments.\nIf it\'s part of a value with spaces, put the whole value in quotes. If not, leave it out.\n',
		],
	])("after a usage error, names %s", async (_name, argv, message) => {
		const result = await cli(argv, { cwd: await tempDir() });
		expect(result.code).toBe(2);
		expect(result.stderr.slice(0, message.length)).toBe(message);
	});

	it("uses exit code 2 when add isn't told what to add", async () => {
		const result = await cli(["add"], { cwd: await tempDir() });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("styles");
	});

	it("uses exit code 2 and shows help when no command is given", async () => {
		const result = await cli([], { cwd: await tempDir() });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("Usage: bartleby");
	});

	it("points to the command's own help after a usage error", async () => {
		const result = await cli(["new", "--nope"], { cwd: await tempDir() });
		expect(result.stderr).toContain(
			"(Run bartleby new --help to see how to use it.)",
		);
	});

	it("with --no-input, never asks in a terminal and says why", async () => {
		const dir = await tempDir();
		const prompter = new FakePrompter({});
		const result = await cli(
			["add", "readme", "--name", "Demo", "--no-input"],
			{ cwd: dir, prompter },
		);
		expect(prompter.asked).toEqual([]);
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Missing values for --tagline, --summary, and --author: --no-input turns off questions.\n" +
				"Pass each one with a value, or leave out --no-input to be asked for them.\n",
		);
	});

	it("with --no-input, skips a file it would ask to replace", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "icons"));
		await writeFile(path.join(dir, "icons", "favicon.svg"), "<svg/>");
		const prompter = new FakePrompter({});
		const result = await cli(
			["add", "icon", "--initial", "B", "--accent", "blue", "--no-input"],
			{ cwd: dir, prompter },
		);
		expect(prompter.asked).toEqual([]);
		expect(result.stdout).toContain(
			"Skipped icons/favicon.svg (exists; use --force to replace it)",
		);
	});
});
