import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

describe("bartleby add changelog", () => {
	it("writes CHANGELOG.md with an Unreleased section and RELEASING.md, asking nothing", async () => {
		const dir = await tempDir();
		const prompter = new FakePrompter();
		const result = await cli(["add", "changelog"], { cwd: dir, prompter });
		expect(result).toEqual({
			code: 0,
			stdout: "Wrote CHANGELOG.md\nWrote RELEASING.md\n",
			stderr: "",
		});
		expect(prompter.asked).toEqual([]);
		const changelog = await read(dir, "CHANGELOG.md");
		expect(changelog).toMatch(/^# Changelog\n/);
		expect(changelog).toContain("All notable changes to this project");
		expect(changelog).toMatch(/\n## Unreleased\n$/);
		expect(await read(dir, "RELEASING.md")).toContain(
			"How to release a new version of this project.",
		);
	});

	it("names the project when .bartleby.toml has its name", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, ".bartleby.toml"),
			'project_name = "Demo"\n',
		);
		await cli(["add", "changelog"], { cwd: dir });
		expect(await read(dir, "CHANGELOG.md")).toContain(
			"All notable changes to Demo are recorded here.",
		);
	});

	it("keeps a changelog that has entries unless --force is passed", async () => {
		const dir = await tempDir();
		const mine = "# Changelog\n\n## Unreleased\n\n- Something.\n";
		await writeFile(path.join(dir, "CHANGELOG.md"), mine);
		const kept = await cli(["add", "changelog"], { cwd: dir });
		expect(kept.stdout).toBe(
			"Skipped CHANGELOG.md (exists; use --force to replace it)\nWrote RELEASING.md\n",
		);
		expect(await read(dir, "CHANGELOG.md")).toBe(mine);
	});
});
