import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { problems, questions } from "../../src/messages.js";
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

	it("asks for missing values in a terminal, offering the folder name", async () => {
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
		expect(validate?.("  ")).toBe(problems.empty);
		expect(validate?.("one\ntwo")).toBe(problems.multiline);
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

	it("keeps other settings and leaves an unchanged file exactly as it is", async () => {
		const dir = await tempDir();
		const toml =
			'# My notes\nname = "Demo"\ntagline = "Does a thing."\nsummary = "It does the thing for you."\nauthor = "Suzen Fylke"\naccent = "moss"\n';
		await writeFile(path.join(dir, "bartleby.toml"), toml);

		await cli(["add", "readme"], { cwd: dir });
		expect(await read(dir, "bartleby.toml")).toBe(toml);

		await cli(["add", "readme", "--name", "Other"], { cwd: dir });
		expect(await settings(dir)).toMatchObject({
			name: "Other",
			accent: "moss",
		});
	});

	it("asks before replacing an edited README in a terminal", async () => {
		const dir = await tempDir();
		await cli(["add", "readme", ...flags], { cwd: dir });
		await writeFile(path.join(dir, "README.md"), "# Demo\n");
		const prompter = new FakePrompter({
			"README.md already exists. Replacing it adds 22 lines. Replace it?": false,
		});
		const result = await cli(["add", "readme"], { cwd: dir, prompter });
		expect(result.stdout).toBe(
			"Skipped README.md (you chose to keep it)\nLeft bartleby.toml as it is (no changes)\n",
		);
		expect(await read(dir, "README.md")).toBe("# Demo\n");
	});

	it("keeps an edited README outside a terminal unless --force is passed", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "README.md"), "# Mine\n");

		const kept = await cli(["add", "readme", ...flags], { cwd: dir });
		expect(kept.stdout).toMatch(
			/^Skipped README\.md \(exists; use --force to replace it\)\n/,
		);
		expect(await read(dir, "README.md")).toBe("# Mine\n");

		const forced = await cli(["add", "readme", "--force"], { cwd: dir });
		expect(forced.stdout).toMatch(/^Replaced README\.md \(adds \d+ lines/);
		expect(await read(dir, "README.md")).toMatch(/^# Demo\n/);
	});

	it("names the flag for a missing value outside a terminal", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "readme", "--name", "Demo"], {
			cwd: dir,
		});
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Missing a value for --tagline/);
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
	])("explains a bad bartleby.toml: %j", async (toml, message) => {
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

	it("explains a license it doesn't know in bartleby.toml", async () => {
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
});
