import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, snapshotTree, tempDir } from "./helpers.js";

const SETTINGS = 'name = "Moth"\ninitial = "M"\naccent = "moss"\n';

/**
 * A project with a src/deep/ directory, in a git repository unless `git` is
 * false. An empty .git is enough, because Bartleby only looks for its name.
 */
async function project({ git = true } = {}) {
	const top = await tempDir();
	const deep = path.join(top, "src", "deep");
	await mkdir(deep, { recursive: true });
	if (git) await mkdir(path.join(top, ".git"));
	await writeFile(path.join(top, "bartleby.toml"), SETTINGS);
	return { top, deep };
}

const files = async (dir: string) => [...(await snapshotTree(dir)).keys()];

const settings = (dir: string) =>
	readFile(path.join(dir, "bartleby.toml"), "utf8");

const using = (dir: string) =>
	`Using the project in ${dir}, where bartleby.toml is.\n`;

describe("in a subdirectory of a project", () => {
	it("uses the project, and prints which one it is", async () => {
		const { top, deep } = await project();
		const result = await cli(["add", "icon"], { cwd: deep });
		expect(result.code).toBe(0);
		expect(result.stdout).toBe(
			[
				`${using(top)}Wrote icons/favicon.svg`,
				"Wrote icons/favicon.png",
				"Wrote icons/apple-touch-icon.png",
				"Updated bartleby.toml (saves icons_directory)",
				"",
			].join("\n"),
		);
		expect(await files(deep)).toEqual([]);
		expect(await settings(top)).toContain('icons_directory = "icons"');
	});

	it("prints nothing about the project in the project's own directory", async () => {
		const { top } = await project();
		const { stdout } = await cli(["add", "icon"], { cwd: top });
		expect(stdout).not.toContain("Using the project");
	});

	it("uses the nearest project", async () => {
		const { top, deep } = await project();
		const nested = path.join(top, "src");
		await writeFile(path.join(nested, "bartleby.toml"), SETTINGS);
		const { stdout } = await cli(["add", "icon"], { cwd: deep });
		expect(stdout.startsWith(using(nested))).toBe(true);
		expect(await settings(top)).toBe(SETTINGS);
	});

	it.each([
		["a repository", async (git: string) => void (await mkdir(git))],
		[
			"a worktree or submodule, where .git is a file",
			(git: string) => writeFile(git, "gitdir: elsewhere\n"),
		],
	])("doesn't look above the top of %s", async (_name, makeGit) => {
		const { top, deep } = await project();
		await makeGit(path.join(top, "src", ".git"));
		const { stdout } = await cli(
			["add", "icon", "--initial", "D", "--accent", "teal"],
			{ cwd: deep },
		);
		expect(stdout).not.toContain("Using the project");
		expect(await settings(deep)).toContain('initial = "D"');
		expect(await settings(top)).toBe(SETTINGS);
	});

	it("looks only in the current directory outside a git repository", async () => {
		const { top, deep } = await project({ git: false });
		const { stdout } = await cli(
			["add", "icon", "--initial", "D", "--accent", "teal"],
			{ cwd: deep },
		);
		expect(stdout).not.toContain("Using the project");
		expect(await settings(deep)).toContain('initial = "D"');
		expect(await settings(top)).toBe(SETTINGS);
	});

	it("starts a project in the current directory with init", async () => {
		const { top, deep } = await project();
		const { code, stdout } = await cli(
			["init", "--add", "changelog", "--name", "Deep", "--registries", "none"],
			{ cwd: deep },
		);
		expect(code).toBe(0);
		expect(stdout).not.toContain("Using the project");
		expect(await files(deep)).toContain("bartleby.toml");
		expect(await settings(top)).toBe(SETTINGS);
	});

	it("starts a project in a directory below the project's", async () => {
		const { top, deep } = await project();
		const { code, stdout } = await cli(
			[
				...["init", "demo", "--name", "Demo", "--tagline", "Does a thing."],
				...["--author", "Ada", "--author-website", "https://ada.example"],
				...["--repository", "https://github.com/ada/demo"],
				...["--site-url", "https://ada.github.io/demo/", "--initial", "D"],
				...["--accent", "teal", "--registries", "none", "--topics", ""],
			],
			{ cwd: deep },
		);
		expect(code).toBe(0);
		expect(stdout).not.toContain("Using the project");
		expect(await files(path.join(deep, "demo"))).toContain("bartleby.toml");
		expect(await settings(top)).toBe(SETTINGS);
	});
});

describe("--out in a subdirectory", () => {
	it("is relative to the subdirectory, and saved relative to the project", async () => {
		const { top, deep } = await project();
		const result = await cli(["add", "icon", "--out", "../images"], {
			cwd: deep,
		});
		expect(result.code).toBe(0);
		expect(await files(path.join(top, "src", "images"))).toContain(
			"favicon.svg",
		);
		expect(await settings(top)).toContain('icons_directory = "src/images"');
	});

	it("is relative to the subdirectory for a draft", async () => {
		const { deep } = await project();
		const result = await cli(
			[
				...["draft", "post", "note", "--title", "A note"],
				...["--description", "A short note.", "--out", "."],
			],
			{ cwd: deep },
		);
		expect(result.code).toBe(0);
		expect(await files(deep)).toHaveLength(1);
	});

	it("is still an error when it's empty", async () => {
		const { top, deep } = await project();
		const result = await cli(["add", "icon", "--out", ""], { cwd: deep });
		expect(result.code).toBe(2);
		expect(await settings(top)).toBe(SETTINGS);
	});
});

describe("the next steps in a subdirectory", () => {
	const RELEASE = ["release", "0.1.0"];

	async function readyToRelease() {
		const made = await project();
		await writeFile(
			path.join(made.top, "bartleby.toml"),
			`${SETTINGS}repository = "https://github.com/ada/moth"\nregistries = []\nversion = "0.1.0-dev.0"\n`,
		);
		await writeFile(
			path.join(made.top, "CHANGELOG.md"),
			"# Changelog\n\n## Unreleased\n\n- Finds moths.\n",
		);
		return made;
	}

	it("start with going to the project, but not in the saved file", async () => {
		const { top, deep } = await readyToRelease();
		const { code, stdout } = await cli(RELEASE, { cwd: deep });
		expect(code).toBe(0);
		const goThere = `\nFirst, go to the project's directory:\n  cd ${top}\n\nNext, `;
		expect(stdout).toContain(goThere);
		const saved = await readFile(
			path.join(top, ".bartleby/next-steps/0.1.0.md"),
			"utf8",
		);
		expect(saved).not.toContain("cd ");
	});

	it("don't mention it in the project's own directory", async () => {
		const { top } = await readyToRelease();
		const { stdout } = await cli(RELEASE, { cwd: top });
		expect(stdout).not.toContain("go to the project's directory");
	});

	it("don't mention it when no step has a command", async () => {
		const { deep } = await project();
		const { code, stdout } = await cli(
			["draft", "microblog", "note", "--subject", "Moths"],
			{ cwd: deep },
		);
		expect(code).toBe(0);
		expect(stdout).toContain("\nNext, ");
		expect(stdout).not.toContain("go to the project's directory");
	});
});
