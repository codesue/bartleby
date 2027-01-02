// ignored_warnings in bartleby.toml, which build site and check both use.
import { describe, expect, it } from "vitest";
import { cli, tempDir } from "../helpers.js";
import { project as newProject, read, write } from "../project.js";

/** A new project with nothing still to write, plus the files given, that ignores these warnings. */
async function project(
	ignored: string[],
	files: Record<string, string> = {},
): Promise<string> {
	const cwd = await newProject();
	const toml = await read(cwd, "bartleby.toml");
	await write(cwd, {
		"README.md":
			"# Demo\n\n## Install\n\nGet it.\n\n## Usage\n\nUse it.\n\n## Contributing\n\nDon't.\n\n## Copyright\n\nMine.\n",
		"site/index.md": "# Demo\n\n## Install\n\nGet it.\n\n## Usage\n\nUse it.\n",
		"docs/index.md": "# Demo\n\nRead it.\n",
		".github/SECURITY.md": "# Security\n\nReport it.\n",
		...files,
		"bartleby.toml": `${files["bartleby.toml"] ?? toml}ignored_warnings = ${JSON.stringify(ignored)}\n`,
	});
	return cwd;
}

const notListed = (file: string) =>
	`Left out ${file} (it isn't under Contents in docs/index.md) [docs-not-listed]\n`;

describe("ignored_warnings", () => {
	it.each(["docs/dev/", "docs/dev", "./docs/dev/"])(
		"ignores a warning in a directory, written as %s",
		async (directory) => {
			const cwd = await project([`docs-not-listed:${directory}`], {
				"docs/dev/a.md": "# A\n",
				"docs/dev/more/b.md": "# B\n",
				"docs/developers.md": "# C\n",
			});
			const result = await cli(["build", "site"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stderr).toBe(
				`${notListed("docs/developers.md")}\nIgnored 2 warnings: docs-not-listed\n`,
			);
		},
	);

	it("goes by the page that isn't listed, not the page with the link", async () => {
		const files = {
			"docs/index.md": "# Demo\n\n[A](dev/a.md)\n",
			"docs/dev/a.md": "# A\n",
		};
		const cwd = await project(["docs-not-listed:docs/dev/"], files);
		const summary = "Ignored 1 warning: docs-not-listed\n";
		expect((await cli(["build", "site"], { cwd })).stderr).toBe(`\n${summary}`);
		expect((await cli(["check"], { cwd })).stdout).toBe(
			`No problems found.\n\n${summary}`,
		);
		const other = await project(["docs-not-listed:docs/index.md"], files);
		expect((await cli(["check"], { cwd: other })).stdout).toContain(
			"docs/index.md links to dev/a.md",
		);
	});

	it("ignores a difference for one file, and still prints how to compare the others", async () => {
		const cwd = await project(["file-diverged:RELEASING.md"], {
			"RELEASING.md": "# Mine\n",
			".github/dependabot.yml": "version: 2\n",
		});
		const { stdout } = await cli(["check"], { cwd });
		expect(stdout).not.toContain("RELEASING.md");
		expect(stdout).toContain(
			".github/dependabot.yml isn't the same as Bartleby's version. [file-diverged]\n",
		);
		expect(stdout).toMatch(
			/\nTo compare \.github\/dependabot\.yml with .*\n\nIgnored 1 warning: file-diverged\n$/,
		);
	});

	it("counts each name when it ignores several, and doesn't report that the project matches", async () => {
		const cwd = await project(
			["file-diverged", "missing-section", "name-mismatch"],
			{
				"RELEASING.md": "# Mine\n",
				".github/dependabot.yml": "version: 2\n",
				"site/index.md": "# Demo\n\n## Install\n\nGet it.\n",
			},
		);
		expect(await cli(["check"], { cwd })).toEqual({
			code: 0,
			stdout:
				"No problems found.\n\nIgnored 3 warnings: 2 file-diverged, 1 missing-section\n",
			stderr: "",
		});
	});

	it("reports what it ignored in a project with no files from Bartleby", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"bartleby.toml":
				'tagline = "Does a thing."\nignored_warnings = ["tagline-mismatch"]\n',
			"package.json": '{ "description": "Did a thing.", "private": true }\n',
		});
		expect((await cli(["check"], { cwd })).stdout).toBe(
			"No problems found.\n\nIgnored 1 warning: tagline-mismatch\n",
		);
	});

	it("ignores warnings about the icon and social preview, but not in add icon", async () => {
		const cwd = await project([
			"low-contrast",
			"long-tagline",
			"missing-characters",
		]);
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml
				.replace("Does a thing.", `ź ${"many long words ".repeat(12)}`)
				.replace('"teal"', '"#333333"'),
		});
		const build = await cli(["build", "site"], { cwd });
		expect(build.code).toBe(0);
		expect(build.stderr).toBe(
			"\nIgnored 3 warnings: 1 low-contrast, 1 long-tagline, 1 missing-characters\n",
		);
		const icon = await cli(["add", "icon", "--dry-run"], { cwd });
		expect(icon.stderr).toMatch(/^Warning: the letter's contrast .*\.\n$/);
	});

	it("reports what it ignored before a broken link stops the build", async () => {
		const cwd = await project(["docs-not-listed"], {
			"docs/index.md": "# Demo\n\n[Gone](gone.md)\n",
			"docs/a.md": "# A\n",
		});
		const result = await cli(["build", "site"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Ignored 1 warning: docs-not-listed\n\nCould not build the page from docs\/index\.md: /,
		);
	});

	it.each([
		["docs-not-lsited", "Did you mean docs-not-listed?"],
		["Docs-not-listed:docs/dev/", "Did you mean docs-not-listed:docs/dev/?"],
		["docs-not-listed:", "Did you mean docs-not-listed?"],
		["low-contrast:site/", "Did you mean low-contrast?"],
		[
			"broken-link",
			"To see the ones you can, go to https://codesue.github.io/bartleby/docs/settings/#ignore-a-warning",
		],
	])("warns about %s, and goes on", async (item, advice) => {
		const cwd = await project([item], { "docs/a.md": "# A\n" });
		const warning = `Warning: ignored_warnings in bartleby.toml has ${item}, which isn't a warning you can ignore. ${advice}\n`;
		const build = await cli(["build", "site"], { cwd });
		expect(build.code).toBe(0);
		expect(build.stderr).toBe(`${warning}${notListed("docs/a.md")}`);
		const check = await cli(["check"], { cwd });
		expect(check.code).toBe(0);
		expect(check.stderr).toBe(warning);
	});

	it("has to be a list", async () => {
		const cwd = await project([]);
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace("= []", '= "docs-not-listed"'),
		});
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toBe(
			'Could not read ignored_warnings from bartleby.toml: it should be a list of text in quotes.\nChange it to ignored_warnings = ["..."], or delete that line, then run bartleby check again.\n',
		);
	});
});
