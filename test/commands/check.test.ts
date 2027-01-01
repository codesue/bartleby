import { rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../../src/paths.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { project, RANGE, read, WORKFLOW, write } from "../project.js";

const VERSION = packageVersion();

/** What check prints about a new project's README, page, docs, and security policy, which start with guidance. */
const UNWRITTEN = [
	"Still to write:",
	"  README.md has no introduction, and nothing under Install or Usage.",
	"  site/index.md has no introduction, and nothing under Install or Usage.",
	"  docs/index.md has no introduction, and nothing under Install Demo or Try it.",
	"  .github/SECURITY.md doesn't cover what counts as a security problem.",
];

describe("bartleby check", () => {
	it("finds no problems in a new project, and lists what to write", async () => {
		const cwd = await project();
		const matches = `No problems found. This project matches Bartleby ${VERSION}.`;
		expect(await cli(["check"], { cwd })).toEqual({
			code: 0,
			stdout: [matches, "", ...UNWRITTEN, ""].join("\n"),
			stderr: "",
		});

		for (const file of [
			"README.md",
			"site/index.md",
			"docs/index.md",
			".github/SECURITY.md",
		]) {
			const text = await read(cwd, file);
			await write(cwd, {
				[file]: text
					.replace(/^<!-- Describe .*$/m, "It does a thing for you.")
					.replace(/^<!-- What counts .*$/m, "Anything that runs a command.")
					.replace(/^## (Install|Usage|Try it).*$/gm, "$&\n\nRun it."),
			});
		}
		expect((await cli(["check"], { cwd })).stdout).toBe(`${matches}\n`);
	});

	it("reports when a project has no files to compare", async () => {
		const cwd = await tempDir();
		await write(cwd, { "bartleby.toml": 'name = "Demo"\n' });
		expect(await cli(["check"], { cwd })).toEqual({
			code: 0,
			stdout: [
				`No problems found. This project has no files to compare with Bartleby ${VERSION}.`,
				"",
				"To add some, such as a README or project page, run bartleby init in the project's directory.",
				"",
			].join("\n"),
			stderr: "",
		});
	});

	it("reports each problem with its fix, and exits with 1", async () => {
		const cwd = await project("^0.1.0");
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace(/^(author_website|site_url) = .*\n/gm, ""),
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
				"  .gitignore ignores site/index.md with the line /site, so the site can't be built from the repository.",
				"    Remove that line.",
				"  bartleby.toml has no author_website or site_url, and the project page needs them.",
				"    Run bartleby update.",
				"  CHANGELOG.md has no Unreleased section, and bartleby release needs it.",
				"    Add a ## Unreleased heading above the latest version.",
				"",
				...UNWRITTEN,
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
				"# Demo\n\n## Quickstart\n\nRun it.\n\n## Installation\n\nGet it.\n\n## Usage\n\nUse it.\n\n## Copyright\n\nMine.\n",
			"RELEASING.md": "# Mine\n",
		});
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toMatch(
			new RegExp(
				[
					"^No problems found\\.",
					"",
					"Still to write:",
					"  site/index\\.md has no introduction, and nothing under Install or Usage\\.",
					"  docs/index\\.md has no introduction, and nothing under Install Demo or Try it\\.",
					"  \\.github/SECURITY\\.md doesn't cover what counts as a security problem\\.",
					"",
					"Differences from Bartleby .*:",
					"  RELEASING\\.md isn't the same as Bartleby's version\\. \\[file-diverged\\]",
					"  \\S+pages\\.yml runs Bartleby latest\\. Bartleby uses a range such as \\^.* \\[no-version-range\\]",
					"  README\\.md has a section called Installation\\. Bartleby calls it Install\\. \\[renamed-section\\]",
					"  README\\.md has no Contributing section\\. \\[missing-section\\]",
					"",
					"To compare RELEASING\\.md with Bartleby's version, run bartleby update --dry-run --force\\. The --dry-run flag keeps your files as they are\\. Without it, --force replaces every file that differs\\.\n$",
				].join("\n"),
			),
		);
	});

	it("prints how to compare a Pages workflow that isn't Bartleby's", async () => {
		const cwd = await project("^0.1.0");
		const workflow = await read(cwd, WORKFLOW);
		await write(cwd, {
			[WORKFLOW]: workflow.replace(
				"  contents: read\n",
				"  contents: read\n  pages: write\n",
			),
		});
		await cli(["update"], { cwd });
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toBe(
			[
				"No problems found.",
				"",
				...UNWRITTEN,
				"",
				`Differences from Bartleby ${VERSION}:`,
				`  ${WORKFLOW} isn't the same as Bartleby's version. [file-diverged]`,
				"",
				`To compare ${WORKFLOW} with Bartleby's version, run bartleby add site --dry-run --force. It compares site/index.md too. The --dry-run flag keeps your files as they are. Without it, --force replaces both.`,
				"",
			].join("\n"),
		);
	});

	it("in a terminal, suggests the commands that ask before they replace a file", async () => {
		const cwd = await project();
		await write(cwd, {
			"RELEASING.md": "# Mine\n",
			[WORKFLOW]: `${await read(cwd, WORKFLOW)}# Mine.\n`,
		});
		const { stdout } = await cli(["check"], {
			cwd,
			prompter: new FakePrompter(),
		});
		expect(stdout).toMatch(
			/, run bartleby update\.\n\nTo compare \S+ with Bartleby's version, run bartleby add site\. When it asks about site\/index\.md, pick No to keep yours\.\n$/,
		);
	});

	it("outside a terminal, suggests commands that show the differences and change nothing", async () => {
		const cwd = await project();
		await write(cwd, {
			"RELEASING.md": `${await read(cwd, "RELEASING.md")}My step.\n`,
			[WORKFLOW]: `${await read(cwd, WORKFLOW)}# My comment.\n`,
		});
		const before = await snapshotTree(cwd);
		const { stdout } = await cli(["check"], { cwd });
		const suggested = [...stdout.matchAll(/run bartleby ([^.]+)\./g)];
		const shown: string[] = [];
		for (const [, command = ""] of suggested) {
			const result = await cli(command.split(" "), { cwd });
			expect(result.code).toBe(0);
			shown.push(...result.stdout.split("\n"));
		}
		expect(shown.filter((line) => /^ {2}[-+] /.test(line))).toEqual([
			"  - My step.",
			"  - # My comment.",
		]);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("compares the rest of a Pages workflow that stays on one version", async () => {
		const cwd = await project();
		const workflow = await read(cwd, WORKFLOW);
		// Only the command, as in docs/stability.md, and not the comment at the top.
		await write(cwd, {
			[WORKFLOW]: workflow.replace(`bartleby@${RANGE}`, `bartleby@${VERSION}`),
		});
		const result = await cli(["check"], { cwd });
		expect(result.stdout).toContain(`${WORKFLOW} runs Bartleby ${VERSION}.`);
		expect(result.stdout).not.toContain("isn't the same");
	});

	it.each([
		["npm run site", "doesn't run Bartleby itself"],
		["npx bartleby build site", "doesn't set the version of Bartleby it runs"],
	])(
		"reports that it didn't compare a Pages workflow that runs %s",
		async (command, reason) => {
			const cwd = await project();
			const workflow = await read(cwd, WORKFLOW);
			await write(cwd, {
				[WORKFLOW]: workflow.replace(/npx --yes .*/, command),
			});
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).toBe(
				[
					"No problems found.",
					"",
					...UNWRITTEN,
					"",
					`Differences from Bartleby ${VERSION}:`,
					`  ${WORKFLOW} ${reason}, so check didn't compare it. [not-compared]`,
					"",
				].join("\n"),
			);
		},
	);

	it("ignores the versions of actions, which Dependabot moves", async () => {
		const cwd = await project();
		for (const file of [WORKFLOW, ".github/workflows/publish.yml"]) {
			const text = await read(cwd, file);
			await write(cwd, {
				[file]: text.replace(/(uses: .*)@v\d+/g, "$1@0123abc # v99.1.0"),
			});
		}
		const result = await cli(["check"], { cwd });
		expect(result.stdout).toMatch(/^No problems found\. This project matches/);
	});

	it("ignores Windows line endings", async () => {
		const cwd = await project();
		for (const file of ["RELEASING.md", WORKFLOW]) {
			const text = await read(cwd, file);
			await write(cwd, { [file]: text.replaceAll("\n", "\r\n") });
		}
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
					'tagline = "T"\nauthor = "A"\nauthor_website = "example"\nrepository = "https://github.com/codesue/demo"\nsite_url = "https://example.com/"\ninitial = "D"\naccent = "teal"\nregistries = ["npm"]\nname = "Demo"\n',
			},
			'Could not use author_website = "example" from bartleby.toml: it should be',
		],
		[
			"a docs page with no title",
			{
				"docs/index.md": "# Demo\n\n## Contents\n\n- [Flags](flags.md)\n",
				"docs/flags.md": "All of them.\n",
			},
			"Could not find a # title in docs/flags.md: ",
		],
		[
			"docs with contents it can't read",
			{ "docs/index.md": "# Demo\n\n## Contents\n\nSoon.\n" },
			"Could not read the contents in docs/index.md: line 5 ",
		],
		[
			"a missing docs directory",
			{
				"bartleby.toml":
					'tagline = "T"\nauthor = "A"\nauthor_website = "https://example.com"\nrepository = "https://github.com/codesue/demo"\nsite_url = "https://example.com/"\ninitial = "D"\naccent = "teal"\nregistries = ["npm"]\nname = "Demo"\ndocs_directory = "guides"\n',
			},
			"Could not find guides/index.md: ",
		],
	])("counts %s as a problem", async (_name, files, message) => {
		const cwd = await project();
		await write(cwd, files);
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stdout).toContain(`Found 1 problem:\n  ${message}`);
	});

	it("lists every broken link as a problem, and links to pages that aren't on the site as differences", async () => {
		const cwd = await project();
		await write(cwd, {
			"site/index.md":
				"# Demo\n\n## Install\n\n[Setup](../docs/setup.md)\n\n## Usage\n\n[A draft](../docs/draft.md) and [changes](../CHANGELOG.md)\n",
			"docs/index.md":
				"# Demo\n\n![A lamp](lamp.png)\n\n## Contents\n\n- [Flags](flags.md)\n- [Gone](gone.md)\n",
			"docs/lamp.png": "png",
			"docs/flags.md": "# Flags\n\n[All](all.md) and [a draft](draft.md#two)\n",
			"docs/draft.md": "# Draft\n",
			"docs/unused.md": "# Unused\n",
		});
		const before = await snapshotTree(cwd);
		const result = await cli(["check"], { cwd });
		expect(result).toEqual({
			code: 1,
			stdout: [
				"Found 3 problems:",
				"  site/index.md links to ../docs/setup.md on line 5, and there's no such file.",
				"    Fix the link or add the file.",
				"  docs/index.md links to gone.md on line 8, and there's no such file.",
				"    Fix the link or add the file.",
				"  docs/flags.md links to all.md on line 3, and there's no such file.",
				"    Fix the link or add the file.",
				"",
				"Still to write:",
				"  README.md has no introduction, and nothing under Install or Usage.",
				"  .github/SECURITY.md doesn't cover what counts as a security problem.",
				"",
				"Differences between this project's files:",
				"  site/index.md links to ../docs/draft.md on line 9. That page isn't under Contents in docs/index.md, so the link goes to the repository. [docs-not-listed]",
				"  docs/flags.md links to draft.md#two on line 3. That page isn't under Contents in docs/index.md, so the link goes to the repository. [docs-not-listed]",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("names the same empty sections in the docs as the build", async () => {
		const cwd = await project();
		await write(cwd, {
			"docs/index.md":
				"# Demo\n\n## Try *it*\n\n## Usage\n\n### From a script\n\n## Contents\n\n- [Flags](flags.md)\n- [Setup](guides/setup.md)\n",
			"docs/flags.md": "# Flags\n\nAll of them.\n",
			"docs/guides/setup.md":
				"# Setup\n\n## On a Mac\n\n<!-- Soon. -->\n\n## On Linux\n",
			"docs/unused.md": "# Unused\n\n## Later\n",
		});
		const found = [
			"docs/index.md has nothing under Try *it*",
			"docs/guides/setup.md has nothing under On a Mac or On Linux",
		];
		const check = await cli(["check"], { cwd });
		expect(check.code).toBe(0);
		expect(check.stdout).toContain(
			`${UNWRITTEN.slice(0, 3).join("\n")}\n${found.map((line) => `  ${line}.\n`).join("")}`,
		);
		expect(check.stdout).not.toContain("unused.md");
		const build = await cli(["build", "site"], { cwd });
		expect(build.stderr.match(/docs\/\S+ has nothing under [^,]+/g)).toEqual(
			found,
		);
	});

	it("goes on past a problem in the docs to everything else", async () => {
		const cwd = await project();
		await write(cwd, {
			"CHANGELOG.md": "# Changelog\n",
			"site/index.md":
				"# Demo\n\n## Install\n\n[Setup](../docs/setup.md)\n\n## Usage\n\n[Flags](../docs/flags.md)\n",
			"docs/index.md":
				"# Demo\n\n## Contents\n\nSoon.\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n- [Flags](flags.md): All of them\n- [Guides](guides.md)\n- [More](guides/README.md)\n- [Gone](gone.md)\n",
			"docs/flags.md": "# Flags\n",
			"docs/guides.md": "Every guide.\n",
			"docs/guides/README.md": "# More\n\n## Later\n",
		});
		const result = await cli(["check"], { cwd });
		const contents = (line: number) => [
			`  Could not read the contents in docs/index.md: line ${line} has something other than a link to a page.`,
			"    Under Contents, use only ### headings and lists of links to your pages, such as - [Install](install.md). Put anything else in another section, then run bartleby build site again.",
		];
		expect(result).toEqual({
			code: 1,
			stdout: [
				"Found 8 problems:",
				...contents(5),
				...contents(7),
				...contents(11),
				"  Could not build docs/guides/README.md: docs/guides.md has the same address on the site, docs/guides/.",
				"    Rename one of them, or take it off the list in docs/index.md, then run bartleby build site again.",
				"  Could not find a # title in docs/guides.md: its page in the docs takes its title from it.",
				"    Start docs/guides.md with a line such as # Install, then run bartleby build site again.",
				"  site/index.md links to ../docs/setup.md on line 5, and there's no such file.",
				"    Fix the link or add the file.",
				"  docs/index.md links to gone.md on line 14, and there's no such file.",
				"    Fix the link or add the file.",
				"  CHANGELOG.md has no Unreleased section, and bartleby release needs it.",
				"    Add a ## Unreleased heading above the latest version.",
				"",
				"Still to write:",
				"  README.md has no introduction, and nothing under Install or Usage.",
				"  docs/guides/README.md has nothing under Later.",
				"  .github/SECURITY.md doesn't cover what counts as a security problem.",
				"",
			].join("\n"),
			stderr: "",
		});
	});

	it("leaves the docs alone without docs_directory", async () => {
		const cwd = await project();
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace(/^docs_directory.*\n/m, ""),
			"docs/index.md": "## Contents\n\nBuilt with another tool.\n",
		});
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toContain("docs/");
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

	describe("when the project's files don't agree", () => {
		/** A package.json that matches the sample project. */
		const manifest = {
			name: "demo",
			version: "0.1.0-dev.0",
			description: "Does a thing.",
			author: "Suzen Fylke <suzen@example.com>",
			repository: "github:codesue/demo",
		};
		const json = (changes: object) =>
			JSON.stringify({ ...manifest, ...changes });
		const lockfile = { "package-lock.json": "{}\n" };

		it("finds nothing when they agree, or when only one has a value", async () => {
			const cwd = await project();
			await write(cwd, {
				...lockfile,
				"package.json": json({ license: "ISC", keywords: ["css"] }),
			});
			const result = await cli(["check"], { cwd });
			expect(result.stdout).toMatch(
				/^No problems found\. This project matches/,
			);
		});

		it.each([
			[
				"versions that differ",
				{ version: "0.2.0-dev.0" },
				"Could not tell whether the version is 0.2.0-dev.0 or 0.1.0-dev.0: it's 0.2.0-dev.0 in package.json and 0.1.0-dev.0 in bartleby.toml.",
			],
			[
				"a version that release can't read",
				{ version: "1.0.0-beta.1" },
				"Could not read the version in package.json: ",
			],
			[
				"a missing repository",
				{ repository: undefined },
				"package.json has no repository, and npm needs it before .github/workflows/publish.yml can publish.\n    Run npm pkg set repository.type=git repository.url=git+https://github.com/codesue/demo.git to add it.\n",
			],
			[
				"another repository",
				{ repository: { url: "git+https://github.com/codesue/old.git" } },
				"The repository is git+https://github.com/codesue/old.git in package.json and https://github.com/codesue/demo in bartleby.toml.",
			],
		])("counts %s as a problem", async (_name, changes, message) => {
			const cwd = await project();
			await write(cwd, { ...lockfile, "package.json": json(changes) });
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(1);
			expect(result.stdout).toContain(`Found 1 problem:\n  ${message}`);
		});

		it("counts a missing lockfile as a problem when the publish workflow runs npm ci", async () => {
			const cwd = await project();
			await write(cwd, { "package.json": json({}) });
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(1);
			expect(result.stdout).toContain(
				[
					"Found 1 problem:",
					"  There's no package-lock.json, and .github/workflows/publish.yml runs npm ci, which needs it.",
					"    Run npm install --package-lock-only to make one, then commit it.",
					"",
				].join("\n"),
			);

			await write(cwd, { "npm-shrinkwrap.json": "{}\n" });
			expect((await cli(["check"], { cwd })).code).toBe(0);
		});

		it("needs no lockfile when the publish workflow doesn't run npm ci", async () => {
			const cwd = await project();
			const publish = ".github/workflows/publish.yml";
			const workflow = await read(cwd, publish);
			await write(cwd, {
				"package.json": json({}),
				[publish]: workflow.replace("run: npm ci", "run: pnpm install"),
			});
			expect((await cli(["check"], { cwd })).stdout).toMatch(
				/^No problems found\./,
			);
		});

		it("ignores the repository and the lockfile in a private package, which npm never publishes", async () => {
			const cwd = await project();
			await write(cwd, {
				"package.json": json({ repository: undefined, private: true }),
			});
			expect((await cli(["check"], { cwd })).code).toBe(0);
		});

		it("lists other values that differ without failing", async () => {
			const cwd = await project();
			const toml = await read(cwd, "bartleby.toml");
			await write(cwd, {
				"bartleby.toml": `${toml}topics = ["css", "web-fonts"]\n`,
				LICENSE: "MIT License\n",
				...lockfile,
				"package.json": json({
					description: "Does things.",
					license: "ISC",
					keywords: ["CSS", "Node.js"],
				}),
				"pyproject.toml": `[project]
name = "demo"
version = "0.1.0.dev0"
description = "Does a thing."
authors = [{ name = "Ada" }, { name = "Grace" }]
classifiers = ["License :: OSI Approved :: MIT License"]
keywords = ["web fonts", "css"]
`,
			});
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).toContain(
				[
					"No problems found.",
					"",
					...UNWRITTEN,
					"",
					"Differences between this project's files:",
					'  "Does things." is the description in package.json, and "Does a thing." is the tagline in bartleby.toml. [tagline-mismatch]',
					"  The license is ISC in package.json and MIT in LICENSE. [license-mismatch]",
					"  The keywords in package.json and the topics in bartleby.toml differ: only the keywords have node-js, and only the topics have web-fonts. [topics-mismatch]",
					"  The author is Ada and Grace in pyproject.toml and Suzen Fylke in bartleby.toml. [author-mismatch]",
					"",
				].join("\n"),
			);
		});
	});

	describe("the README's title and the line under it", () => {
		const HEADING = "Differences between this project's files:\n";
		const RULES = "## Install\n\nGet it.\n";

		it("are differences when they aren't the name and tagline", async () => {
			const cwd = await project();
			const readme = await read(cwd, "README.md");
			await write(cwd, {
				"README.md": readme
					.replace("# Demo", "# ![Logo](logo.svg) Lantern")
					.replace("Does a thing.", "Did a\n[thing](a.md)."),
			});
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).toContain(
				`${HEADING}  The name is Lantern in README.md and Demo in bartleby.toml. [name-mismatch]\n  "Did a thing." is the line under the title in README.md, and "Does a thing." is the tagline in bartleby.toml. [tagline-mismatch]\n`,
			);
		});

		it.each([
			["a link in the title", "# [Demo](https://example.com)\n"],
			["only a logo for a title", "# ![Lantern](logo.svg)\n"],
			[
				"a title in HTML",
				"<h1>Lantern</h1>\n\nMine.\n\n# Install\n\nGet it.\n",
			],
			["the tagline with a link in it", "# Demo\n\nDoes a [thing](a.md).\n"],
			["101 characters", `# Demo\n\n${"a".repeat(101)}\n`],
			["badges", "# Demo\n\n[![CI](a.svg)](b) | [![npm](c.svg)](d)\n"],
			["an image", "# Demo\n\n![A screenshot](a.png)\n\nMine.\n"],
			["HTML", '# Demo\n\n<p align="center">Mine.</p>\n'],
			["inline HTML", "# Demo\n\n<b>Mine.</b>\n"],
			["nothing but a heading", "# Demo\n"],
			["no title above it", "Mine.\n"],
		])("aren't compared, or match, with %s", async (_name, start) => {
			const cwd = await project();
			await write(cwd, { "README.md": `${start}\n${RULES}` });
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).not.toContain(HEADING);
		});

		it("match a name and tagline with Markdown in them", async () => {
			const cwd = await project();
			const change = async (file: string) => {
				const text = await read(cwd, file);
				return text
					.replace("Does a thing.", "Does `a` thing.")
					.replace("Demo", "__demo__");
			};
			await write(cwd, {
				"README.md": await change("README.md"),
				"bartleby.toml": await change("bartleby.toml"),
			});
			const result = await cli(["check"], { cwd });
			expect(result.stdout).not.toContain(HEADING);
		});
	});

	it.each([
		[
			"LICENSE",
			"Apache License\nVersion 2.0, January 2004\n",
			"The license is Apache-2.0 in LICENSE and MIT in bartleby.toml.",
		],
		[
			"COPYING",
			"GNU GENERAL PUBLIC LICENSE\nVersion 2, June 1991\n",
			"The license in bartleby.toml is MIT, but COPYING doesn't look like the MIT License.",
		],
		["LICENSE", "MIT License\n", undefined],
	])(
		"compares the license setting with the license in %s: %j",
		async (file, text, difference) => {
			const cwd = await project();
			const toml = await read(cwd, "bartleby.toml");
			await write(cwd, {
				"bartleby.toml": `${toml}license = "MIT"\n`,
				[file]: text,
			});
			const result = await cli(["check"], { cwd });
			expect(result.code).toBe(0);
			const heading = "Differences between this project's files:\n";
			if (difference === undefined)
				expect(result.stdout).not.toContain(heading);
			else
				expect(result.stdout).toContain(
					`${heading}  ${difference} [license-mismatch]\n`,
				);
		},
	);

	it("counts a workflow with no page to build as a problem", async () => {
		const cwd = await project();
		await rm(path.join(cwd, "site/index.md"));
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stdout).toContain("but there's no site/index.md.\n");
	});

	it("lists a font that's missing, and fonts that fonts.css no longer uses", async () => {
		const cwd = await tempDir();
		await cli(["add", "styles"], { cwd });
		await rm(path.join(cwd, "styles/fonts/HankenGrotesk-Latin.woff2"));
		await write(cwd, { "styles/fonts/HankenGrotesk.woff2": "old" });
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toBe(
			[
				"No problems found.",
				"",
				`Differences from Bartleby ${VERSION}:`,
				"  styles/fonts/HankenGrotesk-Latin.woff2 is missing, and styles/fonts.css uses it. To add it, run bartleby update. [file-diverged]",
				"  styles/fonts.css no longer uses HankenGrotesk.woff2. If nothing else in this project uses it, delete it from styles/fonts/. [unused-fonts]",
				"",
			].join("\n"),
		);
	});

	it("stops when the project runs a later Bartleby", async () => {
		const result = await cli(["check"], { cwd: await project("^99.0.0") });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			`Could not check this project with Bartleby ${VERSION}: its Pages workflow runs a later version, ^99.0.0.`,
		);
	});

	it("reports a directory with nothing to check", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Mine\n" });
		const result = await cli(["check"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"Could not check this directory: it has no files from Bartleby.",
		);
	});
});
