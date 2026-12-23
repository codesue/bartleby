import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../src/paths.js";
import { FIRST_VERSION } from "../src/versions.js";
import { cli, FakePrompter, tempDir } from "./helpers.js";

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
		expect(result.stderr).toContain("unknown option '--nope'");
	});

	it("uses exit code 2 for an unknown command", async () => {
		const result = await cli(["scrivener"], { cwd: await tempDir() });
		expect(result.code).toBe(2);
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
			"Missing a value for --tagline: --no-input turns off questions.\n" +
				"Pass --tagline with a value, or leave out --no-input to be asked for it.\n",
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
