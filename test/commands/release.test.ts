import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { markdownProblems } from "../markdown.js";

const CHANGELOG = [
	"# Changelog",
	"",
	"## Unreleased",
	"",
	"### Added",
	"",
	"- `demo` prints a greeting.",
	"",
	"## 0.0.1 - 2026-01-02",
	"",
	"- The first try.",
	"",
].join("\n");

const NOTES = ".bartleby/drafts/0.1.0/release-notes.md";
const STEPS = ".bartleby/next-steps/0.1.0.md";

/** A project with these files, a changelog with something under Unreleased, and .bartleby/.gitignore. */
async function project(files: Record<string, string>) {
	const cwd = await tempDir();
	const all: Record<string, string> = {
		"CHANGELOG.md": CHANGELOG,
		".bartleby/.gitignore": "*\n",
		...files,
	};
	for (const [file, contents] of Object.entries(all)) {
		await mkdir(path.dirname(path.join(cwd, file)), { recursive: true });
		await writeFile(path.join(cwd, file), contents);
	}
	return {
		cwd,
		read: (file: string) => readFile(path.join(cwd, file), "utf8"),
	};
}

/** A project as `project` makes it, committed on main in a new git repository, then switched to `branch`. */
async function gitProject(files: Record<string, string>, branch = "main") {
	const made = await project(files);
	const git = (...args: string[]) =>
		execFileSync("git", args, { cwd: made.cwd, stdio: "pipe" });
	git("init", "-q", "-b", "main");
	git("add", "-A");
	git(
		"-c",
		"user.name=Test",
		"-c",
		"user.email=test@example.com",
		"-c",
		"commit.gpgsign=false",
		"commit",
		"-q",
		"-m",
		"Start",
	);
	if (branch !== "main") git("switch", "-q", "-c", branch);
	return { ...made, git };
}

const packageJson = (fields: Record<string, unknown>) =>
	`${JSON.stringify({ name: "@me/demo", version: "0.1.0-dev.0", ...fields }, null, 2)}\n`;

const pyproject = [
	"# Built with hatch.",
	"[project]",
	'name = "demo"',
	'version = "0.1.0.dev0"  # set by bartleby release',
	"",
	"[tool.other]",
	'version = "leave me"',
	"",
].join("\n");

const GITHUB_RELEASE = `gh release create v0.1.0 --notes-file ${NOTES}`;

/**
 * What release prints after the files it changed, for a release of 0.1.0 from
 * main's 0.1.0-dev.0. `last` is what comes after the push.
 */
const next = (files: string, last: string[]) =>
	[
		`Next, check ${NOTES}, then run:`,
		"  git switch -c release/0.1",
		`  git add ${files}`,
		'  git commit -m "chore: release 0.1.0"',
		'  git tag -a v0.1.0 -m "chore: release 0.1.0"',
		"  git push -u --follow-tags origin release/0.1",
		...last.map((command) => `  ${command}`),
		"",
	].join("\n");

/** What release prints for bringing the release tagged `tag` into main. */
const bring = (tag: string, versionFiles: string, last: string[]) =>
	[
		"Then bring the release into main. Before you commit, check CHANGELOG.md, even without a conflict, and keep main's new entries under Unreleased:",
		"  git switch main",
		`  git cherry-pick --no-commit ${tag}`,
		`  git restore --source=HEAD --staged --worktree ${versionFiles}`,
		...last.map((command) => `  ${command}`),
		"",
		`If git reports a conflict in ${versionFiles.replace(" ", " or ")}, the git restore command resolves it.`,
		"",
	].join("\n");

/** What release prints last, once it has saved the steps in `file`. */
const saved = (file: string) =>
	`These steps are also in ${file}, in case you want to finish later.\n`;

describe("bartleby release", () => {
	it("for npm, sets the version in package.json and package-lock.json, keeping their style", async () => {
		const lock = `${JSON.stringify(
			{
				name: "@me/demo",
				version: "0.1.0-dev.0",
				lockfileVersion: 3,
				packages: { "": { name: "@me/demo", version: "0.1.0-dev.0" } },
			},
			null,
			"\t",
		)}\n`;
		const { cwd, read } = await project({
			"package.json": packageJson({ bin: { demo: "bin.js" } }),
			"package-lock.json": lock,
		});
		const result = await cli(["release", "0.1.0", "--install-globally"], {
			cwd,
		});
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Updated package.json (sets version to 0.1.0)",
				"Updated package-lock.json (sets version to 0.1.0)",
				"Wrote bartleby.toml (saves registries and install_globally)",
				"Updated CHANGELOG.md (moves Unreleased under 0.1.0)",
				`Wrote ${NOTES}`,
				`Wrote ${STEPS}`,
				"",
				next("package.json package-lock.json bartleby.toml CHANGELOG.md", [
					"npm publish --access public",
					GITHUB_RELEASE,
				]),
				bring("v0.1.0", "package.json package-lock.json", [
					"bartleby release 0.2.0-dev.0",
				]),
				saved(STEPS),
			].join("\n"),
			stderr: "",
		});
		expect(await read("package.json")).toBe(
			packageJson({ version: "0.1.0", bin: { demo: "bin.js" } }),
		);
		expect(await read("package-lock.json")).toBe(
			lock.replaceAll("0.1.0-dev.0", "0.1.0"),
		);
		expect(await read(NOTES)).toContain(
			"```sh\nnpm install -g @me/demo@0.1.0\n```\n",
		);
	});

	it("saves the steps it prints, replacing those from an earlier run", async () => {
		const { cwd, read } = await project({
			"package.json": packageJson({}),
			".github/workflows/publish.yml": "      - run: npm stage publish\n",
			[STEPS]: "Old.\n",
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			`Updated ${STEPS} (replaces the steps from an earlier run)\n`,
		);
		const steps = await read(STEPS);
		expect(steps).toMatch(
			/^# Next steps for 0\.1\.0\n\nThese steps are from `bartleby release`\./,
		);
		// Every command and paragraph that was printed, apart from where they're saved.
		const printed = result.stdout
			.slice(result.stdout.indexOf("Next, check"))
			.split("\n")
			.map((line) => line.trim())
			.filter((line) => line && !line.startsWith("These steps are also in"));
		expect(printed.length).toBeGreaterThan(15);
		for (const line of printed) expect(steps).toContain(`${line}\n`);
		expect(await markdownProblems(STEPS, steps)).toEqual([]);
	});

	it("writes .bartleby/.gitignore in a project without one, and leaves it out of git add", async () => {
		const cwd = await tempDir();
		await writeFile(path.join(cwd, "CHANGELOG.md"), CHANGELOG);
		await writeFile(path.join(cwd, "package.json"), packageJson({}));
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			`Wrote ${NOTES}\nWrote ${STEPS}\nWrote .bartleby/.gitignore\n`,
		);
		expect(result.stdout).toContain(
			"  git add package.json bartleby.toml CHANGELOG.md\n",
		);
	});

	it("for PyPI, sets the [project] version in PyPI's format and keeps the rest of pyproject.toml", async () => {
		const { cwd, read } = await project({ "pyproject.toml": pyproject });
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			"Updated pyproject.toml (sets version to 0.1.0)\n",
		);
		expect(result.stdout).toContain(
			"  python -m build && python -m twine upload dist/*\n",
		);
		expect(await read("pyproject.toml")).toBe(
			pyproject.replace('"0.1.0.dev0"', '"0.1.0"'),
		);
		expect(await read(NOTES)).toContain("pip install demo==0.1.0\n");

		await cli(["release", "0.2.0-dev.1"], { cwd });
		expect(await read("pyproject.toml")).toContain('version = "0.2.0.dev1"');
	});

	it("for both, sets both versions and lists both installs", async () => {
		const { cwd, read } = await project({
			"package.json": packageJson({}),
			"pyproject.toml": pyproject,
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			next("package.json pyproject.toml bartleby.toml CHANGELOG.md", [
				"npm publish --access public",
				"python -m build && python -m twine upload dist/*",
				GITHUB_RELEASE,
			]),
		);
		expect(await read(NOTES)).toContain(
			"npm install @me/demo@0.1.0\npip install demo==0.1.0\n",
		);
	});

	it("uses npm install for a package with a command, and prints how to change that", async () => {
		const { cwd, read } = await project({
			"package.json": packageJson({ bin: "bin.js" }),
			"bartleby.toml": 'registries = ["npm"]\n',
		});
		// A candidate's notes have no install command, so nothing is assumed yet.
		const candidate = await cli(["release", "0.1.0-rc.0"], { cwd });
		expect(candidate.stdout).not.toContain("bartleby.toml");
		const dryRun = await cli(["release", "0.1.0", "--dry-run"], { cwd });
		expect(dryRun.stdout).toContain(
			"\n\nThe release notes would use npm install for @me/demo. If people should install it globally, pass --install-globally.\n",
		);
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			"Updated bartleby.toml (saves install_globally)\n",
		);
		expect(result.stdout).toContain(
			"\n\nThe release notes use npm install for @me/demo. If people should install it globally, set install_globally = true in bartleby.toml, and add -g to the command in the release notes.\n\nNext, ",
		);
		expect(await read("bartleby.toml")).toContain("install_globally = false\n");
		expect(await read(NOTES)).toContain("\nnpm install @me/demo@0.1.0\n");
		const later = await cli(["release", "0.1.1"], { cwd });
		expect(later.stdout).not.toContain("globally");
	});

	it.each([
		["bin", { bin: "bin.js" }],
		["directories.bin", { directories: { bin: "bin" } }],
	])(
		"with --install-globally, saves it and uses npm install -g for a command in %s",
		async (_, fields) => {
			const { cwd, read } = await project({
				"package.json": packageJson(fields),
				"bartleby.toml":
					'registries = ["npm"]\nversion = "0.1.0-dev.0"\ninstall_globally = false\n',
			});
			const args = ["release", "0.1.0", "--install-globally"];
			const result = await cli(args, { cwd });
			expect(result.stdout).toContain(
				"Updated bartleby.toml (sets version to 0.1.0 and saves install_globally)\n",
			);
			expect(result.stdout).not.toContain("If people should");
			expect(await read("bartleby.toml")).toContain(
				"install_globally = true\n",
			);
			expect(await read(NOTES)).toContain("\nnpm install -g @me/demo@0.1.0\n");
			// Main keeps its own bartleby.toml, so it needs the flag as well.
			expect(result.stdout).toContain(
				"  bartleby release 0.2.0-dev.0 --install-globally\n",
			);
		},
	);

	it.each([
		["no command", { "package.json": packageJson({}) }],
		["no npm package", { "pyproject.toml": pyproject }],
	])(
		"refuses --install-globally in a project with %s",
		async (_, files: Record<string, string>) => {
			const { cwd } = await project(files);
			const before = await snapshotTree(cwd);
			const args = ["release", "0.1.0", "--install-globally"];
			const result = await cli(args, { cwd });
			expect(result.code).toBe(2);
			expect(result.stderr).toContain(
				"Could not use --install-globally: this project has no npm package with a command.\n",
			);
			expect(await snapshotTree(cwd)).toEqual(before);
		},
	);

	it("reports an install_globally that isn't true or false, and changes nothing", async () => {
		const { cwd } = await project({
			"package.json": packageJson({ bin: "bin.js" }),
			"bartleby.toml": 'install_globally = "no"\n',
		});
		const before = await snapshotTree(cwd);
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"Could not read install_globally from bartleby.toml: it should be true or false, with no quotes.\n",
		);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it.each([
		["an unscoped package", { name: "demo" }],
		["publishConfig sets the access", { publishConfig: { access: "public" } }],
	])("prints a plain npm publish for %s", async (_, fields) => {
		const { cwd } = await project({ "package.json": packageJson(fields) });
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(`  npm publish\n  ${GITHUB_RELEASE}\n`);
	});

	it("reports that a workflow stages the npm release, and prints how to stage it by hand", async () => {
		const { cwd } = await project({
			"package.json": packageJson({}),
			// A dry run doesn't publish, so ci.yml doesn't count.
			".github/workflows/ci.yml": "      - run: npm publish --dry-run\n",
			".github/workflows/publish.yml": "      - run: npm stage publish\n",
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			[
				next("package.json bartleby.toml CHANGELOG.md", []),
				"Pushing the tag starts .github/workflows/publish.yml, which stages the release on npm. Then approve it:",
				"  npm stage list @me/demo",
				"  npm stage approve STAGE_ID",
				"",
				"To publish it by hand instead, stage it, then approve it the same way:",
				"  npm stage publish",
				"",
				"After it's published, create the GitHub release:",
				`  ${GITHUB_RELEASE}`,
				"",
			].join("\n"),
		);
	});

	it("quotes package names a shell would act on, in the install commands and npm stage list", async () => {
		const { cwd, read } = await project({
			"package.json": '{ "name": "demo; id", "version": "0.1.0-dev.0" }\n',
			"pyproject.toml":
				'[project]\nname = "demo; id"\nversion = "0.1.0.dev0"\n',
			".github/workflows/publish.yml": "      - run: npm stage publish\n",
		});
		const { stdout } = await cli(["release", "0.1.0"], { cwd });
		expect(stdout).toContain("  npm stage list 'demo; id'\n");
		expect(await read(NOTES)).toContain(
			"npm install 'demo; id@0.1.0'\npip install 'demo; id==0.1.0'\n",
		);
	});

	it("reports that a workflow publishes to PyPI, and still lists npm's command", async () => {
		const { cwd } = await project({
			"package.json": packageJson({}),
			"pyproject.toml": pyproject,
			".github/workflows/release.yml":
				"      - uses: pypa/gh-action-pypi-publish@release/v1\n",
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			[
				next("package.json pyproject.toml bartleby.toml CHANGELOG.md", [
					"npm publish --access public",
				]),
				"Pushing the tag starts .github/workflows/release.yml, which publishes the release to PyPI. If the run waits for approval, approve it in the repository's Actions tab.",
				"",
				"To publish it by hand instead, run:",
				"  python -m build && python -m twine upload dist/*",
				"",
				"After it's published, create the GitHub release:",
				`  ${GITHUB_RELEASE}`,
				"",
			].join("\n"),
		);
	});

	it("for neither, sets the version in bartleby.toml and lists no install", async () => {
		const { cwd, read } = await project({
			"bartleby.toml": 'name = "Demo"\nversion = "0.1.0-dev.0"\n',
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.stdout).toContain(
			"Updated bartleby.toml (sets version to 0.1.0 and saves registries)\n",
		);
		expect(result.stdout).toContain(
			`  git push -u --follow-tags origin release/0.1\n  ${GITHUB_RELEASE}\n`,
		);
		expect(result.stdout).not.toContain("publish");
		expect(await read("bartleby.toml")).toBe(
			'name = "Demo"\nversion = "0.1.0"\nregistries = []\n',
		);
		expect(await read(NOTES)).not.toContain("### Install");
	});

	it("moves what's under Unreleased under the new version, dated today", async () => {
		const { cwd, read } = await project({ "package.json": packageJson({}) });
		await cli(["release", "v0.1.0"], { cwd });
		expect(await read("CHANGELOG.md")).toBe(
			CHANGELOG.replace(
				"## Unreleased\n",
				"## Unreleased\n\n## 0.1.0 - 2026-12-15\n",
			),
		);
		expect(await read(NOTES)).toBe(
			"### Added\n\n- `demo` prints a greeting.\n\n### Install\n\n```sh\nnpm install @me/demo@0.1.0\n```\n",
		);
	});

	it("keeps what comes after a ## line in a code block", async () => {
		const changes =
			"- Config:\n\n```sh\n## a comment\n```\n\n- Another change.";
		const { cwd, read } = await project({
			"bartleby.toml": 'version = "0.1.0-dev.0"\nregistries = []\n',
			"CHANGELOG.md": `# Changelog\n\n## Unreleased\n\n${changes}\n\n## 0.0.1\n\n- Old.\n`,
		});
		await cli(["release", "0.1.0"], { cwd });
		expect(await read(NOTES)).toBe(`${changes}\n`);
	});

	it("sets the version under [ project ], written with spaces", async () => {
		const { cwd, read } = await project({
			"pyproject.toml": '[ project ]\nname = "demo"\nversion = "0.1.0.dev0"\n',
		});
		await cli(["release", "0.1.0"], { cwd });
		expect(await read("pyproject.toml")).toContain('version = "0.1.0"\n');
	});

	it("reports that the version comes from a file or the git tag when pyproject.toml doesn't name its source", async () => {
		const { cwd, read } = await project({
			"pyproject.toml": '[project]\nname = "demo"\ndynamic = ["version"]\n',
			"bartleby.toml": 'version = "0.1.0-dev.0"\n',
		});
		const dryRun = await cli(["release", "0.1.0-rc.0", "--dry-run"], { cwd });
		expect(dryRun.stdout).toContain(
			"Would leave pyproject.toml as it is. Its version comes from somewhere else. If that's a file, you'd set 0.1.0rc0 there by hand. If it's the git tag, there's nothing to change.\n",
		);
		const result = await cli(["release", "0.1.0-rc.0"], { cwd });
		expect(result.stdout).toContain(
			"Left pyproject.toml as it is. Its version comes from somewhere else. If that's a file, set 0.1.0rc0 there by hand, and add that file to the commit. If it's the git tag, there's nothing to change.\n",
		);
		expect(await read("bartleby.toml")).toContain('version = "0.1.0-rc.0"');
	});

	it.each([
		["[tool.hatch.version]\npath = 'src/about.py'\n", "src/about.py"],
		["[tool.pdm.version]\nsource = 'file'\npath = 'demo.py'\n", "demo.py"],
		[
			"[tool.setuptools.dynamic]\nversion = {attr = 'demo.__version__'}\n",
			"demo.__version__",
		],
		["[tool.setuptools.dynamic]\nversion = {file = ['VERSION']}\n", "VERSION"],
	])(
		"reports where to set a version that pyproject.toml gets from a file, as in %j",
		async (table, source) => {
			const { cwd } = await project({
				"pyproject.toml": `[project]\nname = "demo"\ndynamic = ["version"]\n\n${table}`,
				"bartleby.toml": 'version = "0.1.0-dev.0"\n',
			});
			const dryRun = await cli(["release", "0.1.0-rc.0", "--dry-run"], { cwd });
			expect(dryRun.stdout).toContain(
				`Would leave pyproject.toml as it is. Its version comes from ${source}, so you'd set 0.1.0rc0 there by hand.\n`,
			);
			const result = await cli(["release", "0.1.0-rc.0"], { cwd });
			expect(result.stdout).toContain(
				`Left pyproject.toml as it is. Its version comes from ${source}, so set 0.1.0rc0 there by hand, and add that file to the commit.\n`,
			);
		},
	);

	it("stops when Unreleased has only empty ### headings", async () => {
		const { cwd } = await project({
			"package.json": packageJson({}),
			"CHANGELOG.md":
				"# Changelog\n\n## Unreleased\n\n### Added\n\n### Fixed\n",
		});
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain("Unreleased");
	});

	it("copies the addresses of links such as [#12] into the release notes", async () => {
		const { cwd, read } = await project({
			"package.json": packageJson({}),
			"CHANGELOG.md":
				"# Changelog\n\n## [Unreleased]\n\n- A greeting. [#12]\n\n## [0.0.1]\n\n- A start. [#1]\n\n[unreleased]: https://example.com/compare\n[#12]: https://example.com/12\n[#1]: https://example.com/1\n",
		});
		await cli(["release", "0.1.0-rc.0"], { cwd });
		expect(await read(".bartleby/drafts/0.1.0-rc.0/release-notes.md")).toMatch(
			/\n- A greeting\. \[#12\]\n\n\[#12\]: https:\/\/example\.com\/12\n$/,
		);
	});

	it("for a release candidate, starts the release branch, writes release notes marked as a candidate's, and leaves Unreleased in place", async () => {
		const { cwd, read } = await project({ "package.json": packageJson({}) });
		const result = await cli(["release", "0.1.0-rc.0"], { cwd });
		const notes = ".bartleby/drafts/0.1.0-rc.0/release-notes.md";
		const steps = ".bartleby/next-steps/0.1.0-rc.0.md";
		expect(result.stdout).toBe(
			[
				"Updated package.json (sets version to 0.1.0-rc.0)",
				"Wrote bartleby.toml (saves registries)",
				`Wrote ${notes}`,
				`Wrote ${steps}`,
				"",
				`Next, check ${notes}, then run:`,
				"  git switch -c release/0.1",
				"  git add package.json bartleby.toml",
				'  git commit -m "chore: release 0.1.0-rc.0"',
				"  git push -u origin release/0.1",
				"",
				saved(steps),
			].join("\n"),
		);
		expect(await read("CHANGELOG.md")).toBe(CHANGELOG);
		expect(await read(notes)).toBe(
			"This is release candidate 0.1.0-rc.0, to test before 0.1.0.\n\n### Added\n\n- `demo` prints a greeting.\n",
		);
	});

	describe("links in the release notes", () => {
		const REPOSITORY = "https://github.com/me/demo";
		const changelog = (...lines: string[]) =>
			["# Changelog", "", "## Unreleased", "", ...lines, ""].join("\n");
		const linkedProject = (repository: string, ...lines: string[]) =>
			project({
				"bartleby.toml": `version = "0.1.0-dev.0"\n${repository}`,
				"CHANGELOG.md": changelog(...lines),
				"docs/settings.md": "# Settings\n",
				"docs/a (b).md": "# A\n",
				"docs/look.png": "",
			});
		const saved = `repository = "${REPOSITORY}"\n`;

		it("lead to the files at the release's tag, and the changelog keeps its own", async () => {
			const lines = [
				"See [Settings](docs/settings.md#color) and [the site](https://example.com).",
				"",
				"- `[Settings](docs/settings.md)` is a link, and so is [Settings](docs/settings.md)",
				'  and, on another line, [Settings](./docs/settings.md "All of them").',
				"  - ![The look](docs/look.png) and [![The look](docs/look.png)](docs/settings.md)",
				"  - [A](<docs/a (b).md>)",
				"",
				"| Code | Link | Again |",
				"| --- | --- | --- |",
				"| `[S](docs/settings.md) \\| b` | [S](docs/settings.md) | [S](docs/settings.md) |",
				"",
				"```md",
				"[Settings](docs/settings.md)",
				"```",
				"",
				"<!-- [Settings](docs/settings.md) -->",
				"",
				"``Two ` ticks [S](docs/settings.md)`` and [S](docs/settings.md)",
			];
			const { cwd, read } = await linkedProject(saved, ...lines);
			const result = await cli(["release", "0.1.0"], { cwd });
			expect(result.stderr).toBe("");
			const blob = `${REPOSITORY}/blob/v0.1.0/docs`;
			const raw = `${REPOSITORY}/raw/v0.1.0/docs`;
			expect(await read(NOTES)).toBe(
				[
					`See [Settings](${blob}/settings.md#color) and [the site](https://example.com).`,
					"",
					`- \`[Settings](docs/settings.md)\` is a link, and so is [Settings](${blob}/settings.md)`,
					`  and, on another line, [Settings](${blob}/settings.md "All of them").`,
					`  - ![The look](${raw}/look.png) and [![The look](${raw}/look.png)](${blob}/settings.md)`,
					`  - [A](${blob}/a%20%28b%29.md)`,
					"",
					"| Code | Link | Again |",
					"| --- | --- | --- |",
					`| \`[S](docs/settings.md) \\| b\` | [S](${blob}/settings.md) | [S](${blob}/settings.md) |`,
					"",
					"```md",
					"[Settings](docs/settings.md)",
					"```",
					"",
					"<!-- [Settings](docs/settings.md) -->",
					"",
					`\`\`Two \` ticks [S](docs/settings.md)\`\` and [S](${blob}/settings.md)`,
					"",
				].join("\n"),
			);
			expect(await read("CHANGELOG.md")).toContain(lines.join("\n"));
		});

		it("lead to the release branch for a candidate, which has no tag", async () => {
			const { cwd, read } = await linkedProject(
				saved,
				"[Settings](docs/settings.md)",
			);
			await cli(["release", "0.1.0-rc.0"], { cwd });
			expect(
				await read(".bartleby/drafts/0.1.0-rc.0/release-notes.md"),
			).toContain(
				`[Settings](${REPOSITORY}/blob/release/0.1/docs/settings.md)`,
			);
		});

		it("stay as they are, with a warning, when Bartleby can't change them", async () => {
			const text = "[Themes](docs/themes.md), [Added](#added), and [out](../).";
			const { cwd, read } = await linkedProject(saved, text);
			const dryRun = await cli(["release", "0.1.0", "--dry-run"], { cwd });
			expect(dryRun.stderr).toBe(
				[
					"Warning: CHANGELOG.md links to docs/themes.md, and there's no such file. Fix the link in CHANGELOG.md.",
					"Warning: CHANGELOG.md links to #added and ../, which won't work on a release page. Change them to full addresses.",
					"",
				].join("\n"),
			);
			const result = await cli(["release", "0.1.0"], { cwd });
			expect(result.code).toBe(0);
			expect(result.stderr).toBe(
				[
					`Warning: ${NOTES} links to docs/themes.md, and there's no such file. Fix the link there and in CHANGELOG.md.`,
					`Warning: ${NOTES} links to #added and ../, which won't work on a release page. Change them to full addresses.`,
					"",
				].join("\n"),
			);
			expect(await read(NOTES)).toBe(`${text}\n`);
		});

		it.each([
			["no repository is saved", ""],
			[
				"the repository isn't on GitHub",
				'repository = "https://example.com/me/demo"\n',
			],
		])("stay as they are, with a warning, when %s", async (_, repository) => {
			const text = "[Settings](docs/settings.md)";
			const { cwd, read } = await linkedProject(repository, text);
			const result = await cli(["release", "0.1.0"], { cwd });
			expect(result.stderr).toBe(
				`Warning: ${NOTES} links to docs/settings.md, which won't work on a release page. Change it to a full address.\n`,
			);
			expect(await read(NOTES)).toBe(`${text}\n`);
		});
	});

	it("for a dev version, changes only the version when the registries are saved, even with nothing under Unreleased", async () => {
		const { cwd } = await project({
			"package.json": packageJson({ version: "0.1.0" }),
			"CHANGELOG.md": "# Changelog\n\n## Unreleased\n",
			"bartleby.toml": 'registries = ["npm"]\n',
		});
		const result = await cli(["release", "0.2.0-dev.0"], { cwd });
		expect(result.stdout).toBe(
			[
				"Updated package.json (sets version to 0.2.0-dev.0)",
				"",
				"Next, run:",
				"  git add package.json",
				'  git commit -m "chore: set version to 0.2.0-dev.0"',
				"",
			].join("\n"),
		);
	});

	it("asks for the version in a terminal, and takes one you type", async () => {
		const { cwd, read } = await project({ "package.json": packageJson({}) });
		const offered = new FakePrompter({ version: "0.1.0-rc.0" });
		await cli(["release"], { cwd, prompter: offered });
		expect(await read("package.json")).toContain('"version": "0.1.0-rc.0"');

		const typed = new FakePrompter({ version: ["other", "0.1.0-rc.5"] });
		await cli(["release"], { cwd, prompter: typed });
		expect(typed.asked).toEqual(["version", "version"]);
		expect(await read("package.json")).toContain('"version": "0.1.0-rc.5"');
	});

	it("after a release, offers the next dev version and a patch, and rejects another minor version", async () => {
		const { cwd } = await project({
			"package.json": packageJson({ version: "1.2.3" }),
		});
		const prompter = new FakePrompter({ version: ["other", "1.2.4"] });
		const select = prompter.select.bind(prompter);
		const offered: string[] = [];
		prompter.select = async (question) => {
			offered.push(...question.options.map((option) => option.value));
			return select(question);
		};
		const text = prompter.text.bind(prompter);
		let validate: ((value: string) => string | undefined) | undefined;
		prompter.text = async (question) => {
			validate = question.validate;
			return text(question);
		};
		await cli(["release"], { cwd, prompter });
		expect(offered).toEqual(["1.3.0-dev.0", "1.2.4", "other"]);
		expect(validate?.("1.3.0")).toBe(
			"Type a patch, or on main, set a dev version first, such as 1.3.0-dev.0.",
		);
		expect(validate?.("1.2.4")).toBeUndefined();
	});

	it.each<{
		name: string;
		files: Record<string, string>;
		args: string[];
		error: string;
		code: number;
	}>([
		{
			name: "a version it doesn't write",
			files: { "package.json": packageJson({}) },
			args: ["0.1.0-beta.1"],
			error:
				'Could not use "0.1.0-beta.1" as the version: Bartleby writes versions such as 0.1.0, 0.1.0-rc.0, and 0.2.0-dev.0.',
			code: 2,
		},
		{
			name: "a pyproject.toml version it can't change on its own line",
			files: {
				"pyproject.toml":
					'[project]\nname = "demo"\nversion = """0.1.0.dev0"""\n',
			},
			args: ["0.1.0"],
			error:
				"Could not set the version in pyproject.toml: Bartleby can't change it the way it's written.",
			code: 1,
		},
		{
			name: "a version that isn't newer",
			files: { "package.json": packageJson({ version: "0.1.0" }) },
			args: ["0.1.0-rc.3"],
			error:
				"Could not release 0.1.0-rc.3: it isn't after the current version, 0.1.0.\nPass a later version, such as bartleby release 0.1.1.",
			code: 2,
		},
		{
			name: "no version outside a terminal",
			files: { "package.json": packageJson({}) },
			args: [],
			error: "Missing the version",
			code: 2,
		},
		{
			name: "a release going on to another minor version, which only main does",
			files: { "package.json": packageJson({ version: "1.2.3" }) },
			args: ["1.3.0-rc.0"],
			error:
				"Could not release 1.3.0-rc.0 after 1.2.3: a release branch holds one minor version, and main should hold a dev version.\nIf you're on main, set a dev version first with bartleby release 1.3.0-dev.0, then release 1.3.0-rc.0.",
			code: 2,
		},
		{
			name: "a version file in a form it doesn't read",
			files: { "package.json": packageJson({ version: "1.0.0-beta.1" }) },
			args: ["1.0.0"],
			error: "Could not read the version in package.json",
			code: 1,
		},
		{
			name: "version files that disagree",
			files: {
				"package.json": packageJson({}),
				"bartleby.toml": 'version = "0.0.9"\n',
			},
			args: ["0.1.0"],
			error:
				"Could not tell whether the version is 0.1.0-dev.0 or 0.0.9: it's 0.1.0-dev.0 in package.json and 0.0.9 in bartleby.toml.\nIf 0.1.0-dev.0 is right, delete the version line from bartleby.toml.",
			code: 1,
		},
		{
			name: "version files that disagree, each in its own form",
			files: {
				"package.json": packageJson({ version: "0.2.0" }),
				"pyproject.toml": pyproject,
			},
			args: ["0.3.0"],
			error:
				"Set the version in pyproject.toml to 0.2.0, or the one in package.json to 0.1.0-dev.0, whichever is right.",
			code: 1,
		},
		{
			name: "a registry it doesn't know in bartleby.toml",
			files: {
				"package.json": packageJson({}),
				"bartleby.toml": 'registries = ["cargo"]\n',
			},
			args: ["0.1.0"],
			error:
				'Could not use registries = "cargo" from bartleby.toml: it should be a list of "npm" and "pypi", or [] for none.',
			code: 1,
		},
		{
			name: "no version anywhere",
			files: { "bartleby.toml": 'name = "Demo"\n' },
			args: ["0.1.0"],
			error:
				"Could not find the project's version in package.json, pyproject.toml, or bartleby.toml",
			code: 1,
		},
		{
			name: "nothing under Unreleased",
			files: {
				"package.json": packageJson({}),
				"CHANGELOG.md":
					"# Changelog\n\n## Unreleased\n\n<!-- Nothing yet. -->\n\n## 0.0.1\n\n- Old.\n",
			},
			args: ["0.1.0-rc.0"],
			error: "Nothing is listed under Unreleased in CHANGELOG.md",
			code: 1,
		},
		{
			name: "no Unreleased section",
			files: {
				"package.json": packageJson({}),
				"CHANGELOG.md": "# Changelog\n\n## 0.0.1\n\n- Old.\n",
			},
			args: ["0.1.0"],
			error: "Could not find an Unreleased section in CHANGELOG.md",
			code: 1,
		},
	])(
		"stops on $name, writing nothing",
		async ({ files, args, error, code }) => {
			const { cwd, read } = await project(files);
			const result = await cli(["release", ...args], { cwd });
			expect(result.code).toBe(code);
			expect(result.stdout).toBe("");
			expect(result.stderr).toContain(error);
			expect(await read("CHANGELOG.md")).toBe(
				files["CHANGELOG.md"] ?? CHANGELOG,
			);
		},
	);

	it("stops when there's no CHANGELOG.md, and prints how to add one", async () => {
		const cwd = await tempDir();
		await writeFile(path.join(cwd, "package.json"), packageJson({}));
		const result = await cli(["release", "0.1.0"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain("Run bartleby add changelog");
	});

	describe("in a git repository", () => {
		it("on main, starts the release branch, even when main holds a release version", async () => {
			const { cwd } = await gitProject({
				"package.json": packageJson({ version: "1.2.3" }),
			});
			const result = await cli(["release", "1.3.0-rc.0"], { cwd });
			expect(result.stdout).toContain(
				'run:\n  git switch -c release/1.3\n  git add package.json bartleby.toml\n  git commit -m "chore: release 1.3.0-rc.0"\n  git push -u origin release/1.3\n',
			);
		});

		it.each([
			[
				"with no upstream yet",
				false,
				"git push -u --follow-tags origin release/0.1",
			],
			["with an upstream", true, "git push --follow-tags"],
		])(
			"on a release branch %s, pushes and brings a patch into main",
			async (_, upstream, push) => {
				const { cwd, git } = await gitProject(
					{ "package.json": packageJson({ version: "0.1.0" }) },
					"release/0.1",
				);
				if (upstream) {
					git("remote", "add", "origin", "../elsewhere");
					git("update-ref", "refs/remotes/origin/release/0.1", "HEAD");
					git("branch", "-q", "-u", "origin/release/0.1");
				}
				const result = await cli(["release", "0.1.1"], { cwd });
				expect(result.stdout).not.toContain("git switch -c");
				expect(result.stdout).toContain(`  ${push}\n`);
				expect(result.stdout).toContain(
					bring("v0.1.1", "package.json", [
						"git add CHANGELOG.md",
						'git commit -m "chore: add 0.1.1 to the changelog"',
						"git push",
					]),
				);
			},
		);

		describe("with a workflow that stages npm releases and publishes to PyPI", () => {
			const files = {
				"package.json": packageJson({}),
				"pyproject.toml": pyproject,
				".github/workflows/publish.yml":
					"      - run: npm stage publish\n      - uses: pypa/gh-action-pypi-publish@release/v1\n",
			};
			const pypi =
				"\nPushing the tag starts .github/workflows/publish.yml, which publishes the release to PyPI.";

			it("before any release has a tag, prints a step to publish npm's first version by hand", async () => {
				const { cwd, git, read } = await gitProject(files);
				// A candidate's tag isn't a release's.
				git("tag", "v0.1.0-rc.0");
				const { stdout } = await cli(["release", "0.1.0"], { cwd });
				const publish = [
					"Pushing the tag starts .github/workflows/publish.yml. npm can't trust a workflow until the package exists, so for a new package, the npm job fails this once.",
					"",
					"If the package isn't on npm yet, publish the first version by hand:",
					"  npm publish --access public",
					"",
					"If the package is on npm and trusts the workflow, approve the staged release:",
					"  npm stage list @me/demo",
					"  npm stage approve STAGE_ID",
				];
				const trust = [
					"If npm doesn't trust the workflow yet, set up trusted publishing and approval before the next release:",
					"  https://codesue.github.io/bartleby/docs/publishing/",
				];
				expect(stdout).toContain(`\n${publish.join("\n")}\n${pypi}`);
				expect(stdout).toContain(
					`resolves it.\n\n${trust.join("\n")}\n\n${saved(STEPS)}`,
				);
				expect(stdout).not.toContain("npm stage publish");
				const steps = await read(STEPS);
				for (const line of [...publish, ...trust])
					expect(steps).toContain(line.trim());
			});

			it("after a release has a tag, prints a step to approve the staged release", async () => {
				const { cwd, git } = await gitProject(files);
				git("tag", "v0.0.1");
				const { stdout } = await cli(["release", "0.1.0"], { cwd });
				expect(stdout).toContain(
					"\nPushing the tag starts .github/workflows/publish.yml, which stages the release on npm. Then approve it:\n",
				);
				expect(stdout).toContain(pypi);
				expect(stdout).not.toContain("npm publish");
				expect(stdout).not.toContain("trusted publishing");
			});
		});

		it("on main after a release, commits the staged changelog section with the next dev version", async () => {
			const { cwd, git } = await gitProject({
				"package.json": packageJson({ version: "0.1.0-dev.3" }),
			});
			await writeFile(
				path.join(cwd, "CHANGELOG.md"),
				"# Changelog\n\n## Unreleased\n\n## 0.1.0 - 2026-12-15\n\n- New.\n",
			);
			git("add", "CHANGELOG.md");
			const result = await cli(["release", "0.2.0-dev.0"], { cwd });
			expect(result.stdout).toContain(
				[
					"  git add package.json bartleby.toml CHANGELOG.md",
					'  git commit -m "chore: add 0.1.0 to the changelog and set version to 0.2.0-dev.0"',
					"  git push -u origin main",
					"",
				].join("\n"),
			);
		});

		it.each<{
			name: string;
			version: string;
			branch: string;
			setup?: string[];
			args: string;
			error: string;
		}>([
			{
				name: "a branch that isn't main or a release branch",
				version: "0.1.0-dev.0",
				branch: "fix-typo",
				args: "0.1.0-rc.0",
				error:
					"Could not release 0.1.0-rc.0 on fix-typo: it goes on main.\nSwitch to it with git switch main, then run bartleby release again.",
			},
			{
				name: "a dev version on a release branch",
				version: "0.1.0",
				branch: "release/0.1",
				args: "0.2.0-dev.0",
				error: "Could not release 0.2.0-dev.0 on release/0.1: it goes on main.",
			},
			{
				name: "a candidate on main when its release branch exists",
				version: "0.1.0-dev.0",
				branch: "main",
				setup: ["branch", "release/0.1"],
				args: "0.1.0-rc.0",
				error:
					"Could not release 0.1.0-rc.0 on main: it goes on release/0.1.\nSwitch to it with git switch release/0.1",
			},
			{
				name: "a patch with no release branch",
				version: "1.2.3",
				branch: "main",
				setup: ["tag", "v1.2.3"],
				args: "1.2.4",
				error:
					"Could not release 1.2.4 on main: it goes on release/1.2, which doesn't exist yet.\nStart release/1.2 from v1.2.3 with git switch -c release/1.2 v1.2.3, cherry-pick the fix onto it, then run bartleby release again.",
			},
			{
				name: "a patch that skips a number",
				version: "1.2.3",
				branch: "main",
				setup: ["tag", "v1.2.3"],
				args: "1.2.5",
				error: "Start release/1.2 from v1.2.3 with git switch -c",
			},
			{
				name: "a patch with no release branch, when only an older release has a tag",
				version: "1.2.3",
				branch: "main",
				setup: ["tag", "v1.2.2"],
				args: "1.2.4",
				error:
					"Could not release 1.2.4 on main: it goes on release/1.2, which doesn't exist yet.\nFind the commit of the last 1.2 release. Start release/1.2 from it with git switch -c release/1.2 COMMIT, cherry-pick the fix onto it, then run bartleby release again.",
			},
		])(
			"stops on $name, writing nothing",
			async ({ version, branch, setup, args, error }) => {
				const files = { "package.json": packageJson({ version }) };
				const { cwd, git, read } = await gitProject(files, branch);
				if (setup) git(...setup);
				const result = await cli(["release", args], { cwd });
				expect(result.code).toBe(1);
				expect(result.stderr).toContain(error);
				expect(await read("package.json")).toBe(files["package.json"]);
			},
		);
	});
});
