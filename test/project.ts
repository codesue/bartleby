// A sample project for the tests of commands that work on one that exists.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { packageVersion } from "../src/paths.js";
import { cli, tempDir } from "./helpers.js";

export const WORKFLOW = ".github/workflows/pages.yml";

/** The range the running Bartleby writes, such as ^0.3.0. */
export const RANGE = `^${packageVersion().split(".").slice(0, 2).join(".")}.0`;

export const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

export async function write(dir: string, files: Record<string, string>) {
	for (const [file, text] of Object.entries(files)) {
		await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
		await writeFile(path.join(dir, file), text);
	}
}

/** A project made with init, with everything it can add, then changed to run Bartleby `runs` in its Pages workflow. */
export async function project(runs = RANGE) {
	const cwd = await tempDir();
	const flags = {
		add: "readme,changelog,github,site,docs",
		name: "Demo",
		tagline: "Does a thing.",
		author: "Suzen Fylke",
		"author-website": "https://suzenfylke.com",
		repository: "https://github.com/codesue/demo",
		"site-url": "https://suzenfylke.com/demo/",
		initial: "D",
		accent: "teal",
		registries: "npm",
	};
	const args = Object.entries(flags).flatMap(([k, v]) => [`--${k}`, v]);
	await cli(["init", ...args], { cwd });
	const workflow = await read(cwd, WORKFLOW);
	await write(cwd, { [WORKFLOW]: workflow.replaceAll(RANGE, runs) });
	return cwd;
}
