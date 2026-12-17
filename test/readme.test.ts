// Keeps the README's Usage block in step with the commands.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { buildProgram } from "../src/cli.js";
import { packageRoot } from "../src/paths.js";
import { cli, FakePrompter, noGlobalIgnore, tempDir } from "./helpers.js";

/** The lines of the first sh code block under ## Usage in README.md. */
async function usageLines(): Promise<string[]> {
	const readme = await readFile(`${packageRoot}/README.md`, "utf8");
	const usage = readme.split("\n## Usage\n")[1];
	const block = usage?.match(/```sh\n([\s\S]*?)\n```/)?.[1];
	if (!block) throw new Error("README.md has no sh code block under ## Usage.");
	return block.split("\n");
}

/** "bartleby release [version]  # a new version, ..." → "bartleby release [version]" */
const synopsis = (line: string) => line.split("#")[0]?.trim() ?? "";

/** The command's words, without "bartleby" and its arguments: ["add", "icon"]. */
const commandWords = (line: string) =>
	synopsis(line)
		.split(" ")
		.slice(1)
		.filter((word) => !/^[[<]/.test(word));

describe("README.md", () => {
	it("lists commands that exist, with the arguments their help shows", async () => {
		const lines = await usageLines();
		expect(lines.length).toBeGreaterThan(0);
		for (const line of lines) {
			const result = await cli([...commandWords(line), "--help"], {
				cwd: await tempDir(),
			});
			// An unknown command shows the help of the command above it, so the
			// usage line is what tells them apart.
			const usage = result.stdout.split("\n")[0]?.replace(" [options]", "");
			expect(usage, line).toBe(`Usage: ${synopsis(line)}`);
		}
	});

	it("lists every command", async () => {
		// Each top-level command, and each part, format, or target under add,
		// draft, and build. Draft templates are listed in the comments instead.
		const program = buildProgram({
			cwd: await tempDir(),
			prompter: new FakePrompter({}, false),
			stdout: { write: () => true },
			stderr: { write: () => true },
			now: new Date(),
			globalIgnore: async () => noGlobalIgnore,
		});
		const commands = program.commands.flatMap((command) =>
			command.commands.length === 0
				? [command.name()]
				: command.commands.map((sub) => `${command.name()} ${sub.name()}`),
		);
		const listed = (await usageLines()).map((line) =>
			commandWords(line).join(" "),
		);
		expect(listed.sort()).toEqual(commands.sort());
	});
});
