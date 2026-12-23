import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { projectDetails, repositoryAddress } from "../src/details.js";
import { tempDir } from "./helpers.js";
import { write } from "./project.js";

describe("projectDetails", () => {
	it("reads package.json, and prefers the README's title to the package's name", async () => {
		const root = await tempDir();
		await write(root, {
			"README.md": "![logo](logo.svg)\n\n# [Io](https://io.example) `repl`\n",
			"package.json": JSON.stringify({
				name: "@codesue/io-repl",
				description: "A mini Python REPL\n for the browser",
				author: "Ada Lovelace <ada@example.com> (https://example.com)",
				license: "MIT",
				repository: { url: "git+https://github.com/codesue/io.git" },
			}),
		});
		expect(await projectDetails(root)).toEqual({
			name: "Io repl",
			description: "A mini Python REPL for the browser",
			author: "Ada Lovelace",
			repository: "https://github.com/codesue/io.git",
			license: { file: "package.json", name: "MIT" },
		});
	});

	it("reads pyproject.toml, with its license from a classifier", async () => {
		const root = await tempDir();
		await write(root, {
			"pyproject.toml": `[project]
name = "clementine"
description = "A sweet little Python package"
authors = [{name = "Ada Lovelace", email = "ada@example.com"}]
classifiers = ["Topic :: Utilities", "License :: OSI Approved :: MIT License"]
`,
		});
		expect(await projectDetails(root)).toEqual({
			name: "clementine",
			description: "A sweet little Python package",
			author: "Ada Lovelace",
			repository: undefined,
			license: { file: "pyproject.toml", name: "MIT License" },
		});
	});

	it("ignores empty fields, scopes, and npm's UNLICENSED", async () => {
		const root = await tempDir();
		await write(root, {
			"README.md": "No title.\n",
			"package.json": JSON.stringify({
				name: "@codesue/demo",
				description: "",
				author: "",
				license: "UNLICENSED",
			}),
		});
		const details = await projectDetails(root);
		expect(details).toEqual({ name: "demo" });
	});

	it("falls back to the git remote for the repository", async () => {
		const root = await tempDir();
		const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
		git("init", "--quiet");
		git("remote", "add", "origin", "git@github.com:codesue/io.git");
		expect(await projectDetails(root)).toEqual({
			repository: "https://github.com/codesue/io.git",
		});
	});
});

describe("repositoryAddress", () => {
	it.each([
		["codesue/io", "https://github.com/codesue/io"],
		["github:codesue/io", "https://github.com/codesue/io"],
		["git://github.com/codesue/io.git", "https://github.com/codesue/io.git"],
		[
			"git+ssh://git@github.com/codesue/io.git",
			"https://github.com/codesue/io.git",
		],
		["https://example.com/codesue/io", "https://example.com/codesue/io"],
	])("reads %s", (written, address) => {
		expect(repositoryAddress(written)).toBe(address);
	});
});
