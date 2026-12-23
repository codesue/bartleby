import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	pageIgnoredBy,
	planBartlebyIgnore,
	planSiteIgnore,
} from "../src/gitignore.js";
import { Plan } from "../src/plan.js";
import { tempDir } from "./helpers.js";

describe("planSiteIgnore", () => {
	it.each([
		["_site/", false],
		["_site", false],
		["/_site/", false],
		["**/_site/", false],
		["_site/**", false],
		["  _site/  ", false],
		["# _site/", true],
		["_site-old/", true],
		["_site/\n!_site/", true],
		["", true],
	])("with %j in .gitignore, adds _site/: %s", async (text, adds) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".gitignore"), text);
		const plan = new Plan(dir);
		expect(await planSiteIgnore(plan, dir)).toBe(adds);
		expect(plan.files.length).toBe(adds ? 1 : 0);
	});
});

describe("pageIgnoredBy", () => {
	it.each([
		["/site", ["/site"]],
		["site/\n**/site/", ["site/", "**/site/"]],
		["_site/", []],
		["# site/", []],
		["site/\n!site/", []],
		["", []],
	])("with %j in .gitignore, finds %j", async (text, lines) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".gitignore"), text);
		expect(await pageIgnoredBy(dir)).toEqual(lines);
	});

	it("finds nothing without a .gitignore", async () => {
		expect(await pageIgnoredBy(await tempDir())).toEqual([]);
	});
});

describe("planBartlebyIgnore", () => {
	/** Writes what the plan holds, as runPlan would for new files. */
	async function write(plan: Plan) {
		for (const file of plan.files) {
			await mkdir(path.dirname(file.path), { recursive: true });
			await writeFile(file.path, file.contents);
		}
	}

	it("makes git ignore everything in .bartleby/, its .gitignore included", async () => {
		const repo = await tempDir();
		const home = await tempDir();
		// A fresh home and global config, so no one's own gitignore takes part.
		const env: NodeJS.ProcessEnv = {
			...process.env,
			HOME: home,
			USERPROFILE: home,
			GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"),
			GIT_CONFIG_NOSYSTEM: "1",
		};
		delete env.XDG_CONFIG_HOME;
		const git = (...args: string[]) =>
			execFileSync("git", args, { cwd: repo, env, encoding: "utf8" });
		git("init", "--quiet");

		const plan = new Plan(repo);
		await planBartlebyIgnore(plan, repo);
		await write(plan);
		await mkdir(path.join(repo, ".bartleby/drafts/1.0.0"), { recursive: true });
		await writeFile(path.join(repo, ".bartleby/drafts/note.md"), "Hi.\n");
		await writeFile(
			path.join(repo, ".bartleby/drafts/1.0.0/release-notes.md"),
			"Hi.\n",
		);

		expect(git("status", "--porcelain", "--untracked-files=all")).toBe("");
	});

	it("leaves a .gitignore that's already there alone", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, ".bartleby"));
		await writeFile(path.join(dir, ".bartleby/.gitignore"), "drafts/\n");
		const plan = new Plan(dir);
		await planBartlebyIgnore(plan, dir);
		expect(plan.files).toEqual([]);
	});
});
