import { rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../../src/paths.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { project, read, WORKFLOW, write } from "../project.js";

const VERSION = packageVersion();

describe("bartleby check", () => {
	it("finds nothing in a new project", async () => {
		const cwd = await project();
		expect(await cli(["check"], { cwd })).toEqual({
			code: 0,
			stdout: `No problems found. This project matches Bartleby ${VERSION}.\n`,
			stderr: "",
		});
	});

	it("reports each problem with its fix, and exits with 1", async () => {
		const cwd = await project("^0.1.0");
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace(/^(author_website|page_url) = .*\n/gm, ""),
			"CHANGELOG.md": "# Changelog\n",
			".gitignore": "/site\n",
		});
		const before = await snapshotTree(cwd);
		const prompter = new FakePrompter();
		const result = await cli(["check"], { cwd, prompter });
		expect(result).toEqual({
			code: 1,
			stdout: [
				"Found 4 problems:",
				`  ${WORKFLOW} runs Bartleby ^0.1.0, which doesn't include ${VERSION}.`,
				"    Run bartleby update.",
				"  .gitignore ignores site/index.md with the line /site, and the Pages workflow needs it.",
				"    Remove that line.",
				"  bartleby.toml has no author_website or page_url, and the project page needs them.",
				"    Run bartleby update.",
				"  CHANGELOG.md has no Unreleased section, and bartleby release needs it.",
				"    Add a ## Unreleased heading above the latest version.",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(prompter.asked).toEqual([]);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("lists differences without failing", async () => {
		const cwd = await project("latest");
		await write(cwd, {
			"README.md":
				"# Demo\n\n## Quickstart\n\n## Installation\n\n## Usage\n\n## Copyright\n",
			"RELEASING.md": "# Mine\n",
		});
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toMatch(
			new RegExp(
				[
					"^No problems found\\.",
					"",
					"Differences from Bartleby .*:",
					"  RELEASING\\.md isn't the same as Bartleby's version\\.",
					"  \\S+pages\\.yml runs Bartleby latest\\. Bartleby uses a range such as \\^.*",
					"  README\\.md has a section called Installation\\. Bartleby calls it Install\\.",
					"  README\\.md has no Contributing section\\.",
					"",
					"To compare RELEASING\\.md with Bartleby's version, run bartleby update\\.\n$",
				].join("\n"),
			),
		);
	});

	it("ignores Windows line endings", async () => {
		const cwd = await project();
		const text = await read(cwd, "RELEASING.md");
		await write(cwd, { "RELEASING.md": text.replaceAll("\n", "\r\n") });
		const result = await cli(["check"], { cwd });
		expect(result.stdout).toMatch(/^No problems found\. This project matches/);
	});

	it.each([
		[
			"a page with no title",
			{ "site/index.md": "## Install\n\n## Usage\n" },
			"site/index.md has no # title, and the project page needs it.",
		],
		[
			"a setting the page can't use",
			{
				"bartleby.toml":
					'tagline = "T"\nauthor = "A"\nauthor_website = "example"\nrepository = "https://github.com/codesue/demo"\npage_url = "https://example.com/"\ninitial = "D"\naccent = "teal"\nregistries = ["npm"]\nname = "Demo"\n',
			},
			'Could not use author_website = "example" from bartleby.toml: it should be',
		],
	])("counts %s as a problem", async (_name, files, message) => {
		const cwd = await project();
		await write(cwd, files);
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stdout).toContain(`Found 1 problem:\n  ${message}`);
	});

	it("counts another workflow that publishes to the same registry as a problem", async () => {
		const cwd = await project();
		await write(cwd, {
			".github/workflows/npm.yml": "      - run: npm publish\n",
			".github/workflows/pypi.yml": "      - run: twine upload dist/*\n",
		});
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stdout).toContain(
			[
				"Found 1 problem:",
				"  .github/workflows/npm.yml publishes to npm, and so does .github/workflows/publish.yml, so two workflows would try to publish each release.",
				"    Delete one of them.",
				"",
			].join("\n"),
		);
	});

	it("counts a workflow with no page to build as a problem", async () => {
		const cwd = await project();
		await rm(path.join(cwd, "site/index.md"));
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stdout).toContain("but there's no site/index.md.\n");
	});

	it("stops when the project runs a later Bartleby", async () => {
		const result = await cli(["check"], { cwd: await project("^99.0.0") });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			`Could not check this project with Bartleby ${VERSION}: its Pages workflow runs a later version, ^99.0.0.`,
		);
	});

	it("explains a folder with nothing to check", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Mine\n" });
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"Could not check this folder: it has no files from Bartleby.",
		);
	});
});
