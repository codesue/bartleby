import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { answerProblems, questions } from "../../src/messages.js";
import type { TextQuestion } from "../../src/prompter.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const flags = [
	"--name",
	"Demo",
	"--tagline",
	"Does a thing.",
	"--summary",
	"It does the thing for you.",
	"--author",
	"Suzen Fylke",
];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const settings = async (dir: string) => parse(await read(dir, "bartleby.toml"));

describe("bartleby add readme", () => {
	it("writes README.md from the flags and saves them in bartleby.toml", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(result).toEqual({
			code: 0,
			stdout:
				"Wrote README.md\nWrote bartleby.toml (saves name, tagline, summary, and author)\n",
			stderr: "",
		});
		const readme = await read(dir, "README.md");
		expect(readme).toMatch(
			/^# Demo\n\nDoes a thing\.\n\nIt does the thing for you\.\n/,
		);
		expect(readme).toContain("Copyright © 2026 Suzen Fylke.");
		expect(await settings(dir)).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			summary: "It does the thing for you.",
			author: "Suzen Fylke",
		});
	});

	it("asks for missing values in a terminal, offering the directory name", async () => {
		const dir = await tempDir();
		const asked: TextQuestion[] = [];
		const prompter = new FakePrompter({
			"--name": "Demo",
			"--tagline": "Does a thing.",
			"--summary": "It does the thing for you.",
			"--author": "Ada Lovelace",
		});
		const text = prompter.text.bind(prompter);
		prompter.text = async (question) => {
			asked.push(question);
			return text(question);
		};

		const result = await cli(["add", "readme"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(asked.map((q) => q.message)).toEqual([
			questions.name,
			questions.tagline,
			questions.summary,
			questions.author,
		]);
		expect(asked[0]?.initialValue).toBe(path.basename(dir));
		const validate = asked[0]?.validate;
		expect(validate?.("  ")).toBe(answerProblems.empty);
		expect(validate?.("one\ntwo")).toBe(answerProblems.multiline);
		expect(validate?.("Demo")).toBeUndefined();
		expect(await settings(dir)).toMatchObject({
			name: "Demo",
			author: "Ada Lovelace",
		});
		expect(await read(dir, "README.md")).toContain(
			"Copyright © 2026 Ada Lovelace. All rights reserved.",
		);
	});

	it("doesn't ask again for values saved in bartleby.toml", async () => {
		const dir = await tempDir();
		await cli(["add", "readme", ...flags], { cwd: dir });
		const prompter = new FakePrompter();
		const result = await cli(["add", "readme"], { cwd: dir, prompter });
		expect(prompter.asked).toEqual([]);
		expect(result.stdout).toBe(
			"Left README.md as it is (no changes)\nLeft bartleby.toml as it is (no changes)\n",
		);
	});

	it("saves a flag that differs from the saved value, without asking", async () => {
		const dir = await tempDir();
		await cli(["add", "readme", ...flags], { cwd: dir });
		const result = await cli(
			["add", "readme", "--tagline", "Does two things.", "--force"],
			{ cwd: dir },
		);
		expect(result.stdout).toBe(
			"Replaced README.md (adds 1 line and removes 1 line)\nUpdated bartleby.toml (saves tagline)\n",
		);
		expect(await settings(dir)).toMatchObject({ tagline: "Does two things." });
	});

	it.each([
		["", /--name: it's empty/],
		["one\ntwo", /--name: it has a line break in it/],
	])("rejects --name %j", async (value, message) => {
		const dir = await tempDir();
		const result = await cli(["add", "readme", ...flags, "--name", value], {
			cwd: dir,
		});
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(message);
	});

	it.each([
		[
			'name = "Demo\n',
			/^Could not read bartleby\.toml: line 1 isn't valid TOML/,
		],
		[
			"name = 3\n",
			/^Could not read name from bartleby\.toml: it should be text/,
		],
	])("reports a bad bartleby.toml: %j", async (toml, message) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), toml);
		const result = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(message);
	});

	it("ends with a License section when bartleby.toml names a license", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "bartleby.toml"),
			'license = "Apache-2.0"\n',
		);
		await cli(["add", "readme", ...flags], { cwd: dir });
		const readme = await read(dir, "README.md");
		expect(readme).toMatch(
			/\n## License\n\nDemo is released under the \[Apache License 2\.0\]\(LICENSE\)\.\n$/,
		);
		expect(readme).not.toContain("Copyright");
	});

	it.each([
		[
			"MIT",
			"LICENSE",
			"MIT License\n\nCopyright (c) 2026 Ada\n",
			"MIT License",
		],
		[
			"Apache",
			"LICENSE.md",
			"   Apache License\n   Version 2.0, January 2004\n",
			"Apache License 2.0",
		],
		[
			"another",
			"COPYING",
			"GNU GENERAL PUBLIC LICENSE\nVersion 2, June 1991\n",
			"terms in its license file",
		],
	])(
		"links to a license file with %s license",
		async (_name, file, text, title) => {
			const dir = await tempDir();
			await writeFile(path.join(dir, file), text);
			await cli(["add", "readme", ...flags], { cwd: dir });
			expect(await read(dir, "README.md")).toContain(
				`\n## License\n\nDemo is released under the [${title}](${file}).\n`,
			);
		},
	);

	it("links to a choice of licenses, such as MIT or Apache", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "LICENSE-APACHE"), "Apache License\n");
		await writeFile(path.join(dir, "LICENSE-MIT"), "MIT License\n");
		await cli(["add", "readme", ...flags], { cwd: dir });
		expect(await read(dir, "README.md")).toContain(
			"\n## License\n\nDemo is released under the [terms in its license files](LICENSE-APACHE).\n",
		);
	});

	it.each([
		["MIT-LICENSE.txt", "is released under"],
		["license-header.js", "does not have a license"],
	])("with only %s, writes that the project %s", async (file, text) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, file), "MIT License\n");
		await cli(["add", "readme", ...flags], { cwd: dir });
		expect(await read(dir, "README.md")).toContain(text);
	});

	it("uses the license file when bartleby.toml names another license", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'license = "MIT"\n');
		await writeFile(path.join(dir, "COPYING"), "GNU GENERAL PUBLIC LICENSE\n");
		await cli(["add", "readme", ...flags], { cwd: dir });
		expect(await read(dir, "README.md")).toContain(
			"\n## License\n\nDemo is released under the [terms in its license file](COPYING).\n",
		);
	});

	it("reports a license it doesn't know in bartleby.toml", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'license = "GPL"\n');
		const result = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not use license = "GPL" from bartleby\.toml: it should be one of MIT or Apache-2\.0/,
		);
	});

	it("uses the current year in the copyright notice", async () => {
		const dir = await tempDir();
		await cli(["add", "readme", ...flags], {
			cwd: dir,
			now: new Date(2031, 0, 1),
		});
		expect(await read(dir, "README.md")).toContain("Copyright © 2031");
	});

	it("prints how to change the description on GitHub when the tagline changes", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "bartleby.toml"),
			'repository = "https://github.com/codesue/demo"\ntopics = ["css"]\n',
		);
		const step =
			"Next, set the repository's description on GitHub with the gh CLI:\n  gh repo edit codesue/demo --description 'Does a thing.'\n";
		const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
		git("init", "--quiet");
		git("remote", "add", "origin", "https://github.com/codesue/demo");
		const first = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(first.stdout.endsWith(step)).toBe(true);
		const again = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(again.stdout).not.toContain("gh repo");

		// With no origin, there's no repository to change.
		git("remote", "remove", "origin");
		const changed = [...flags, "--tagline", "Does another thing."];
		const result = await cli(["add", "readme", ...changed], { cwd: dir });
		expect(result.stdout).toContain("(saves tagline)");
		expect(result.stdout).not.toContain("gh repo");
	});
});
