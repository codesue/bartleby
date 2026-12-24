import { writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { detectRegistries, ecosystems } from "../src/registries.js";
import { tempDir } from "./helpers.js";

async function project(files: Record<string, string>): Promise<string> {
	const dir = await tempDir();
	for (const [file, contents] of Object.entries(files))
		await writeFile(path.join(dir, file), contents);
	return dir;
}

describe("detectRegistries", () => {
	it.each([
		["a package.json", { "package.json": '{ "name": "a" }' }, ["npm"]],
		[
			"a private package.json",
			{ "package.json": '{ "name": "a", "private": true }' },
			[],
		],
		[
			"a pyproject.toml with [project]",
			{ "pyproject.toml": '[project]\nname = "a"\n' },
			["pypi"],
		],
		[
			"a pyproject.toml without [project]",
			{ "pyproject.toml": "[tool.ruff]\nline-length = 88\n" },
			[],
		],
		[
			"both",
			{
				"package.json": "{}",
				"pyproject.toml": "[project]  # metadata\n",
			},
			["npm", "pypi"],
		],
		["neither", {}, []],
	])("finds the registries for %s", async (_name, files, expected) => {
		expect(await detectRegistries(await project(files))).toEqual(expected);
	});

	it("finds none in a directory that doesn't exist", async () => {
		const dir = await tempDir();
		expect(await detectRegistries(path.join(dir, "missing"))).toEqual([]);
	});
});

describe("ecosystems", () => {
	it("always lists GitHub Actions, and pip for PyPI", () => {
		expect(ecosystems([])).toEqual(["github-actions"]);
		expect(ecosystems(["npm", "pypi"])).toEqual([
			"github-actions",
			"npm",
			"pip",
		]);
	});
});
