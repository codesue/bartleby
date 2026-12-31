import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siteUrl } from "../src/inputs.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "./helpers.js";
import { write } from "./project.js";

describe("siteUrl", () => {
	it.each([
		["https://you.github.io/project", "https://you.github.io/project/"],
		["https://you.github.io/project/", "https://you.github.io/project/"],
		["https://example.com", "https://example.com/"],
		["  https://Example.com/a/b  ", "https://example.com/a/b/"],
		["https://example.com/index.html", "https://example.com/index.html"],
		["https://you.github.io/sketch.js", "https://you.github.io/sketch.js/"],
	])("reads %j as %j", (value, url) => {
		expect(siteUrl(value)).toBe(url);
	});
});

describe("outside a terminal", () => {
	const README = ["--name", "--tagline", "--summary", "--author"];
	const ICON = ["--initial", "--accent"];
	const SITE = [
		...README,
		"--author-website",
		"--repository",
		"--site-url",
		...ICON,
	];

	it.each<[string, string[]]>([
		["new demo", SITE],
		["add site", SITE],
		["add docs", SITE],
		["add readme", README],
		["add icon", ICON],
		["add social-preview", ["--name", "--tagline", "--site-url", "--accent"]],
		["add changelog", ["--name"]],
		["add github", ["--repository"]],
		["init --add readme,github", [...README, "--repository"]],
		["init --add changelog,github", ["--name", "--repository"]],
		["init --add changelog --license mit", ["--name", "--author"]],
		["init --add site,github", SITE],
		["init --add docs", SITE],
		["draft post note", ["--title", "--description"]],
		["draft microblog farewell", ["--name", "--repository"]],
	])(
		"bartleby %s names every missing value at once, and only those",
		async (words, flags) => {
			const cwd = await tempDir();
			const args = words.split(" ");
			const all = await cli(args, { cwd });
			expect(all.code).toBe(2);
			const listed = all.stderr.split(":")[0]?.match(/--[a-z-]+/g);
			expect(listed).toEqual(flags);
			expect((await snapshotTree(cwd)).size).toBe(0);
		},
	);

	it("leaves out values saved in bartleby.toml", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"bartleby.toml": 'name = "Demo"\nauthor = "Ada"\naccent = "teal"\n',
		});
		const result = await cli(["add", "readme"], { cwd });
		expect(result.stderr).toBe(
			"Missing values for --tagline and --summary: Bartleby only asks questions when it runs in a terminal.\nPass each one with a value, or run the command in a terminal.\n",
		);
	});
});

describe("what an error suggests when Bartleby can't ask", () => {
	afterEach(() => vi.unstubAllEnvs());

	/** A project in a directory called moth, so the directory's name is known. */
	async function moth(files: Record<string, string>): Promise<string> {
		const cwd = path.join(await tempDir(), "moth");
		await mkdir(cwd);
		await write(cwd, files);
		return cwd;
	}

	/** The lines under "Bartleby suggests:", without their indent. */
	function suggested(stderr: string): string[] {
		const list = stderr.split("\n\nBartleby suggests:\n")[1] ?? "";
		return list
			.split("\n")
			.filter(Boolean)
			.map((line) => line.trim());
	}

	const PACKAGE = JSON.stringify({
		description: "Ada's moth tracker.",
		author: "Ada Lovelace <ada@example.com>",
		repository: "github:ada/tracker",
	});
	/** For the questions that offer nothing. */
	const ANSWERS = {
		"--summary": "It tracks moths.",
		"--tagline": "Tracks moths.",
		"--author": "Ada",
		"--author-website": "https://example.com",
		"--repository": "https://example.com/moth",
		"--site-url": "https://moth.example/",
		"--accent": "moss",
		"--registries": "",
		"--topics": "",
		"--alternative": "",
	};

	it.each<{
		args: string[];
		files?: Record<string, string>;
		offers: Record<string, string>;
		lines: string[];
	}>([
		{
			args: ["init", "--add", "site"],
			files: { "README.md": "# Io\n", "package.json": PACKAGE },
			offers: {
				"--name": "Io",
				"--tagline": "Ada's moth tracker.",
				"--author": "Ada Lovelace",
				"--repository": "https://github.com/ada/tracker",
				"--site-url": "https://ada.github.io/tracker/",
				"--initial": "I",
			},
			lines: [
				"--name Io (from README.md)",
				"--tagline 'Ada'\\''s moth tracker.' (from package.json)",
				"--author 'Ada Lovelace' (from package.json)",
				"--repository https://github.com/ada/tracker (from package.json)",
				"--site-url https://ada.github.io/tracker/ (from the repository's address)",
				"--initial I (from the first letter of the name)",
			],
		},
		{
			args: ["new", "lantern", "--repository", "https://github.com/ada/lamp"],
			offers: {
				"--name": "lantern",
				"--site-url": "https://ada.github.io/lamp/",
				"--initial": "L",
			},
			lines: [
				"--name lantern (from the directory's name)",
				"--site-url https://ada.github.io/lamp/ (from the repository's address)",
				"--initial L (from the first letter of the directory's name)",
			],
		},
		{
			args: ["add", "readme"],
			offers: { "--name": "moth" },
			lines: ["--name moth (from the directory's name)"],
		},
		{
			args: ["add", "readme"],
			files: { "package.json": PACKAGE },
			offers: {
				"--name": "moth",
				"--tagline": "Ada's moth tracker.",
				"--author": "Ada Lovelace",
			},
			lines: [
				"--name moth (from the directory's name)",
				"--tagline 'Ada'\\''s moth tracker.' (from package.json)",
				"--author 'Ada Lovelace' (from package.json)",
			],
		},
		{
			args: ["add", "site"],
			files: {
				"README.md": "# Io\n",
				"pyproject.toml":
					'[project]\nname = "io"\ndescription = "Tracks moths."\nauthors = [{ name = "Ada" }]\n',
			},
			offers: {
				"--name": "Io",
				"--tagline": "Tracks moths.",
				"--author": "Ada",
				"--initial": "I",
			},
			lines: [
				"--name Io (from README.md)",
				"--tagline 'Tracks moths.' (from pyproject.toml)",
				"--author Ada (from pyproject.toml)",
				"--initial I (from the first letter of the name)",
			],
		},
		{
			args: ["add", "icon"],
			files: { "bartleby.toml": 'name = "Io"\n' },
			offers: { "--initial": "I" },
			lines: ["--initial I (from the first letter of the name)"],
		},
		{
			args: ["add", "social-preview"],
			files: { "README.md": "# Io\n", "package.json": PACKAGE },
			offers: {
				"--name": "Io",
				"--tagline": "Ada's moth tracker.",
				"--site-url": "https://ada.github.io/tracker/",
			},
			lines: [
				"--name Io (from README.md)",
				"--tagline 'Ada'\\''s moth tracker.' (from package.json)",
				"--site-url https://ada.github.io/tracker/ (from the repository's address)",
			],
		},
		{
			args: ["add", "changelog"],
			offers: { "--name": "moth" },
			lines: ["--name moth (from the directory's name)"],
		},
		{
			args: ["add", "github"],
			files: { "package.json": PACKAGE },
			offers: { "--repository": "https://github.com/ada/tracker" },
			lines: [
				"--repository https://github.com/ada/tracker (from package.json)",
			],
		},
		{
			args: ["draft", "microblog", "release"],
			files: {
				"CHANGELOG.md": "# Changelog\n\n## 0.2.0 - 2026-12-01\n\n- Moths.\n",
				"package.json": PACKAGE,
			},
			offers: {
				"--release-version": "0.2.0",
				"--name": "moth",
				"--repository": "https://github.com/ada/tracker",
			},
			lines: [
				"--release-version 0.2.0 (from CHANGELOG.md)",
				"--name moth (from the directory's name)",
				"--repository https://github.com/ada/tracker (from package.json)",
			],
		},
		{
			args: ["retire"],
			files: { "CHANGELOG.md": "# Changelog\n", "package.json": PACKAGE },
			offers: {
				"--name": "moth",
				"--repository": "https://github.com/ada/tracker",
			},
			lines: [
				"--name moth (from the directory's name)",
				"--repository https://github.com/ada/tracker (from package.json)",
			],
		},
	])(
		"bartleby $args.0 $args.1 suggests what its questions offer, and uses none of it",
		async ({ args, files = {}, offers, lines }) => {
			const cwd = await moth(files);
			const before = await snapshotTree(cwd);
			const result = await cli(args, { cwd });
			expect(result.code).toBe(2);
			expect(suggested(result.stderr)).toEqual(lines);
			expect(await snapshotTree(cwd)).toEqual(before);

			const prompter = new FakePrompter({ ...ANSWERS, ...offers });
			const asked = await cli([...args, "--dry-run"], { cwd, prompter });
			expect(asked.code).toBe(0);
			expect(prompter.offered).toMatchObject(offers);
		},
	);

	it("suggests what init would tick", async () => {
		const cwd = await moth({ "README.md": "# Io\n", "docs/a.md": "# A\n" });
		const result = await cli(["init"], { cwd });
		expect(suggested(result.stderr)).toEqual([
			"--add changelog,github,site (from what the project is missing)",
		]);
	});

	it("suggests the likely next versions for a release", async () => {
		const cwd = await moth({ "bartleby.toml": 'version = "0.2.0"\n' });
		const result = await cli(["release"], { cwd });
		expect(result.code).toBe(2);
		expect(suggested(result.stderr)).toEqual([
			"0.3.0-dev.0 (the next dev version, for the work that comes next)",
			"0.2.1 (patch: fixes only)",
		]);
	});

	it("offers the name in your git settings when no file names the author", async () => {
		const settings = path.join(await tempDir(), "gitconfig");
		await writeFile(settings, "[user]\n\tname = Grace Hopper\n");
		vi.stubEnv("GIT_CONFIG_GLOBAL", settings);
		for (const args of [
			["new"],
			["new", "lantern"],
			["init", "--add", "readme"],
			["add", "readme"],
		]) {
			const { stderr } = await cli(args, { cwd: await moth({}) });
			expect(suggested(stderr)).toContain(
				"--author 'Grace Hopper' (from your git settings)",
			);
			const prompter = new FakePrompter({
				...ANSWERS,
				path: "lantern",
				"--name": "Moth",
				"--initial": "M",
			});
			const result = await cli(args, { cwd: await moth({}), prompter });
			expect(result.code).toBe(0);
			expect(prompter.offered["--author"]).toBe("Grace Hopper");
		}

		const cwd = await moth({ "package.json": PACKAGE });
		const { stderr } = await cli(["add", "readme"], { cwd });
		expect(suggested(stderr)).toContain(
			"--author 'Ada Lovelace' (from package.json)",
		);
	});

	it("suggests what it can when new has no path", async () => {
		const cwd = await moth({ "notes.txt": "mine\n" });
		const result = await cli(["new", "--name", "Io"], { cwd });
		expect(result.stderr).toMatch(/^Missing the path, and values for /);
		expect(suggested(result.stderr)).toEqual([
			"--initial I (from the first letter of the name)",
		]);
	});

	it("leaves out a suggestion from a file with a problem, and still names what's missing", async () => {
		const cwd = await moth({ "package.json": "{" });
		const result = await cli(["add", "site"], { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Missing values for --name, /);
		expect(suggested(result.stderr)).toEqual([
			"--name moth (from the directory's name)",
			"--initial M (from the first letter of the directory's name)",
		]);
	});

	it("adds a README even if package.json has a problem", async () => {
		const cwd = await moth({ "package.json": "{" });
		const prompter = new FakePrompter({ ...ANSWERS, "--name": "Moth" });
		const result = await cli(["add", "readme"], { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.offered["--name"]).toBe("moth");
	});

	it("doesn't offer an initial that Charter can't draw", async () => {
		const cwd = await moth({ "bartleby.toml": 'name = "灯"\n' });
		const result = await cli(["add", "icon"], { cwd });
		expect(result.stderr).not.toContain("suggests");
		const prompter = new FakePrompter({ "--initial": "D", "--accent": "moss" });
		await cli(["add", "icon", "--dry-run"], { cwd, prompter });
		expect(prompter.offered["--initial"]).toBeUndefined();
	});
});
