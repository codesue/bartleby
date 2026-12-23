import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const settings = async (dir: string) => parse(await read(dir, "bartleby.toml"));

/** The package-ecosystem lines of dependabot.yml. */
const ecosystems = async (dir: string) =>
	[
		...(await read(dir, ".github/dependabot.yml")).matchAll(
			/ecosystem: (\S+)/g,
		),
	].map((match) => match[1]);

describe("bartleby add github", () => {
	it("writes .github/ and saves the registries", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "github", "--registries", "npm"], {
			cwd: dir,
		});
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Wrote .github/ISSUE_TEMPLATE/bug.md",
				"Wrote .github/ISSUE_TEMPLATE/idea.md",
				"Wrote .github/PULL_REQUEST_TEMPLATE.md",
				"Wrote .github/dependabot.yml",
				"Wrote bartleby.toml (saves registries)",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await ecosystems(dir)).toEqual(["github-actions", "npm"]);
		expect(await settings(dir)).toEqual({ registries: ["npm"] });
		expect(await read(dir, ".github/PULL_REQUEST_TEMPLATE.md")).toContain(
			"I'm not accepting pull requests for this project.",
		);
	});

	it.each([
		["npm,pypi", ["npm", "pypi"], ["github-actions", "npm", "pip"]],
		["PyPI, npm", ["npm", "pypi"], ["github-actions", "npm", "pip"]],
		["none", [], ["github-actions"]],
	])("reads --registries %j", async (flag, saved, listed) => {
		const dir = await tempDir();
		await cli(["add", "github", "--registries", flag], { cwd: dir });
		expect(await settings(dir)).toEqual({ registries: saved });
		expect(await ecosystems(dir)).toEqual(listed);
	});

	it.each(["cargo", "", "npm,cargo", "none,npm"])(
		"rejects --registries %j",
		async (flag) => {
			const dir = await tempDir();
			const result = await cli(["add", "github", "--registries", flag], {
				cwd: dir,
			});
			expect(result.code).toBe(2);
			expect(result.stderr).toMatch(/^Could not use ".*" as the registries/);
		},
	);

	it("detects the registries outside a terminal", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), '{ "name": "demo" }\n');
		await writeFile(
			path.join(dir, "pyproject.toml"),
			'[project]\nname = "demo"\n',
		);
		await cli(["add", "github"], { cwd: dir });
		expect(await settings(dir)).toEqual({ registries: ["npm", "pypi"] });
	});

	it("asks in a terminal, with the detected registries ticked", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), '{ "name": "demo" }\n');
		const prompter = new FakePrompter({ "--registries": "pypi" });
		let ticked: string[] | undefined;
		const multiselect = prompter.multiselect.bind(prompter);
		prompter.multiselect = async (question) => {
			ticked = question.initialValues;
			return multiselect(question);
		};
		await cli(["add", "github"], { cwd: dir, prompter });
		expect(ticked).toEqual(["npm"]);
		expect(await settings(dir)).toEqual({ registries: ["pypi"] });
	});

	it("doesn't ask again once the registries are saved", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), "registries = []\n");
		const prompter = new FakePrompter();
		const result = await cli(["add", "github"], { cwd: dir, prompter });
		expect(prompter.asked).toEqual([]);
		expect(result.stdout).toContain("Left bartleby.toml as it is");
		expect(await ecosystems(dir)).toEqual(["github-actions"]);
	});

	it("explains a bad saved registry", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "bartleby.toml"),
			'registries = ["cargo"]\n',
		);
		const result = await cli(["add", "github"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not use registries = "cargo" from bartleby\.toml/,
		);
	});

	it("explains a package.json it can't read", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), "{ nope");
		const result = await cli(["add", "github"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not read package\.json: it isn't valid JSON/,
		);
		expect(result.stderr).toContain("pass --registries");
	});

	it("writes an ordinary pull request template when the project has a license", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'license = "MIT"\n');
		await cli(["add", "github", "--registries", "none"], { cwd: dir });
		const template = await read(dir, ".github/PULL_REQUEST_TEMPLATE.md");
		expect(template).toContain("What does this change, and why?");
		expect(template).not.toContain("not accepting");
	});

	it("writes an ordinary pull request template when there's a license file", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "LICENSE"), "MIT License\n");
		await cli(["add", "github", "--registries", "none"], { cwd: dir });
		expect(await read(dir, ".github/PULL_REQUEST_TEMPLATE.md")).not.toContain(
			"not accepting",
		);
	});

	it("keeps an edited dependabot.yml outside a terminal", async () => {
		const dir = await tempDir();
		await cli(["add", "github", "--registries", "npm"], { cwd: dir });
		await writeFile(path.join(dir, ".github/dependabot.yml"), "version: 2\n");
		const result = await cli(["add", "github"], { cwd: dir });
		expect(result.stdout).toContain(
			"Skipped .github/dependabot.yml (exists; use --force to replace it)",
		);
		expect(await read(dir, ".github/dependabot.yml")).toBe("version: 2\n");
	});
});
