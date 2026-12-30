// Builds Bartleby's website, for the tests that check it.
import { cp } from "node:fs/promises";
import path from "node:path";
import { expect } from "vitest";
import { packageRoot } from "../../src/paths.js";
import { cli, tempDir } from "../helpers.js";

/** Builds the website in a temporary directory, and returns the directory. */
export async function buildWebsite(): Promise<string> {
	const cwd = await tempDir();
	// The docs link to the changelog, and build site stops at a broken link.
	const needed = [
		"site",
		"docs",
		"CHANGELOG.md",
		"bartleby.toml",
		"package.json",
	];
	for (const name of needed)
		await cp(path.join(packageRoot, name), path.join(cwd, name), {
			recursive: true,
		});
	expect((await cli(["build", "site"], { cwd })).code).toBe(0);
	return cwd;
}
