import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

describe("bartleby add changelog", () => {
	it("asks for the name and registries, writes CHANGELOG.md and RELEASING.md, and saves both answers", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), "{}\n");
		const prompter = new FakePrompter({
			"--name": "Demo",
			"--registries": "npm,pypi",
		});
		const result = await cli(["add", "changelog"], { cwd: dir, prompter });
		expect(result).toEqual({
			code: 0,
			stdout:
				"Wrote CHANGELOG.md\nWrote RELEASING.md\nWrote bartleby.toml (saves name and registries)\n",
			stderr: "",
		});
		expect(prompter.asked).toEqual(["--name", "--registries"]);
		expect(prompter.offered["--registries"]).toEqual(["npm"]);
		const changelog = await read(dir, "CHANGELOG.md");
		expect(changelog).toMatch(/^# Changelog\n/);
		expect(changelog).toContain("All notable changes to Demo");
		expect(changelog).toMatch(/\n## Unreleased\n$/);
		expect(await read(dir, "RELEASING.md")).toContain(
			"How to release a new version of Demo.",
		);
	});

	it("asks nothing when bartleby.toml has the name and registries", async () => {
		const dir = await tempDir();
		const toml = 'name = "Demo"\nregistries = ["npm"]\n';
		await writeFile(path.join(dir, "bartleby.toml"), toml);
		const prompter = new FakePrompter();
		await cli(["add", "changelog"], { cwd: dir, prompter });
		expect(prompter.asked).toEqual([]);
		expect(await read(dir, "CHANGELOG.md")).toContain(
			"All notable changes to Demo are recorded here.",
		);
		expect(await read(dir, "bartleby.toml")).toBe(toml);
	});

	it("outside a terminal, needs the name, and saves the registries it detects", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), "{}\n");
		const missing = await cli(["add", "changelog"], { cwd: dir });
		expect(missing.code).toBe(2);
		expect(missing.stderr).toContain("Missing a value for --name");

		await cli(["add", "changelog", "--name", "Demo"], { cwd: dir });
		expect(await read(dir, "bartleby.toml")).toContain(
			'name = "Demo"\nregistries = [ "npm" ]\n',
		);
	});
});
