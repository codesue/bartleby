// Checks that every command named in docs/index.md exists. The page doesn't have
// to list every command.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { packageRoot } from "../../src/paths.js";
import { cli, tempDir } from "../helpers.js";

/** Each command in a code block or inline code, without "bartleby": "build site". */
async function namedCommands(): Promise<string[]> {
	const page = await readFile(`${packageRoot}/docs/index.md`, "utf8");
	const inBlocks = page.matchAll(/^\s*bartleby (.+)$/gm);
	const inline = page.matchAll(/`bartleby ([^`]+)`/g);
	return [...inBlocks, ...inline].map(([, command = ""]) => command);
}

describe("docs/index.md", () => {
	it("names only commands that exist", async () => {
		const commands = await namedCommands();
		// One from a code block, and one from inline code.
		expect(commands).toContain("build site");
		expect(commands).toContain("check");

		const cwd = await tempDir();
		for (const command of commands) {
			const result = await cli([...command.split(" "), "--help"], { cwd });
			expect(result.code, `bartleby ${command}: ${result.stderr}`).toBe(0);
		}
	});
});
