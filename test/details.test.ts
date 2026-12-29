import { describe, expect, it } from "vitest";
import { projectDetails } from "../src/details.js";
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
				keywords: ["Python", " repl ", 3],
			}),
		});
		expect(await projectDetails(root)).toEqual({
			name: { value: "Io repl", from: "README.md" },
			description: {
				value: "A mini Python REPL for the browser",
				from: "package.json",
			},
			author: { value: "Ada Lovelace", from: "package.json" },
			license: { file: "package.json", name: "MIT" },
			keywords: ["Python", "repl"],
		});
	});

	it("reads pyproject.toml, with its license from a classifier", async () => {
		const root = await tempDir();
		await write(root, {
			"pyproject.toml": `[project]
name = "clementine"
description = "A sweet little Python package"
authors = [{name = "Ada Lovelace", email = "ada@example.com"}]
keywords = ["fruit"]
classifiers = ["Topic :: Utilities", "License :: OSI Approved :: MIT License"]
`,
		});
		expect(await projectDetails(root)).toEqual({
			name: { value: "clementine", from: "pyproject.toml" },
			description: {
				value: "A sweet little Python package",
				from: "pyproject.toml",
			},
			author: { value: "Ada Lovelace", from: "pyproject.toml" },
			license: { file: "pyproject.toml", name: "MIT License" },
			keywords: ["fruit"],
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
				keywords: [],
			}),
		});
		const details = await projectDetails(root);
		expect(details).toEqual({
			name: { value: "demo", from: "package.json" },
		});
	});
});
