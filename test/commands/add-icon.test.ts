import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { answerProblems, questions } from "../../src/messages.js";
import type { SelectQuestion, TextQuestion } from "../../src/prompter.js";
import { accentTones } from "../../src/tokens.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const files = ["favicon.svg", "favicon.png", "apple-touch-icon.png"];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const settings = async (dir: string) => parse(await read(dir, "bartleby.toml"));

describe("bartleby add icon", () => {
	it("writes the favicons to icons/ and saves the initial, accent, and directory", async () => {
		const dir = await tempDir();
		const result = await cli(
			["add", "icon", "--initial", "B", "--accent", "moss"],
			{
				cwd: dir,
			},
		);
		expect(result).toEqual({
			code: 0,
			stdout: [
				...files.map((file) => `Wrote icons/${file}`),
				"Wrote bartleby.toml (saves initial, accent, and icons_directory)",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await read(dir, "icons/favicon.svg")).toContain('fill="#8db872"');
		expect(await settings(dir)).toEqual({
			initial: "B",
			accent: "moss",
			icons_directory: "icons",
		});
	});

	it("writes the initial as a capital", async () => {
		const dir = await tempDir();
		await cli(["add", "icon", "--initial", "b", "--accent", "blue"], {
			cwd: dir,
		});
		expect(await settings(dir)).toMatchObject({ initial: "B" });
		expect(await read(dir, "icons/favicon.svg")).toBe(
			await read(
				path.join(import.meta.dirname, ".."),
				"snapshots/icon/favicon.svg",
			),
		);
	});

	it("capitalizes a saved lowercase initial and saves the capital", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'initial = "b"\n');
		const result = await cli(["add", "icon", "--accent", "blue"], {
			cwd: dir,
		});
		expect(result.stdout).toMatch(
			/\nUpdated bartleby\.toml \(saves initial, accent, and icons_directory\)\n$/,
		);
		expect(await settings(dir)).toMatchObject({ initial: "B" });
	});

	it("writes to public/ when the project has one", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "public"));
		const result = await cli(
			["add", "icon", "--initial", "B", "--accent", "blue"],
			{
				cwd: dir,
			},
		);
		expect(result.stdout).toMatch(/^Wrote public\/favicon\.svg\n/);
	});

	it("writes to the directory named by --out, and to it again without --out", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "public"));
		const result = await cli(
			[
				"add",
				"icon",
				"--initial",
				"B",
				"--accent",
				"blue",
				"--out",
				"static/img",
			],
			{ cwd: dir },
		);
		expect(result.stdout).toMatch(/^Wrote static\/img\/favicon\.svg\n/);
		expect(await settings(dir)).toMatchObject({
			icons_directory: "static/img",
		});

		const again = await cli(["add", "icon"], { cwd: dir });
		expect(again.stdout).toMatch(/^Left static\/img\/favicon\.svg as it is/);
	});

	it("saves a hex accent in lowercase, with its #", async () => {
		const dir = await tempDir();
		await cli(["add", "icon", "--initial", "B", "--accent", "ABC"], {
			cwd: dir,
		});
		expect(await settings(dir)).toMatchObject({ accent: "#aabbcc" });
		expect(await read(dir, "icons/favicon.svg")).toContain('fill="#aabbcc"');
	});

	it("asks for the initial and accent in a terminal", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'name = "wren"\n');
		const texts: TextQuestion[] = [];
		const selects: SelectQuestion<string>[] = [];
		const prompter = new FakePrompter({ "--initial": "w", "--accent": "moss" });
		const text = prompter.text.bind(prompter);
		const select = prompter.select.bind(prompter);
		prompter.text = async (question) => {
			texts.push(question);
			return text(question);
		};
		prompter.select = async (question) => {
			selects.push(question);
			return select(question);
		};

		const result = await cli(["add", "icon"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(texts.map((q) => q.message)).toEqual([questions.initial]);
		expect(texts[0]?.initialValue).toBe("W");
		const validate = texts[0]?.validate;
		expect(validate?.("AB")).toBe(answerProblems.notOneLetter);
		expect(validate?.("ß")).toBeUndefined();
		expect(validate?.("Ж")).toBe(answerProblems.notInCharter);
		expect(validate?.("q")).toBeUndefined();

		expect(selects.map((q) => q.message)).toEqual([questions.accent]);
		expect(selects[0]?.options.map((option) => option.value)).toEqual([
			"blue",
			"coral",
			"moss",
			"teal",
			"plum",
			"custom",
		]);
		expect(selects[0]?.initialValue).toBe("blue");
		expect(selects[0]?.options.map((option) => option.color)).toEqual([
			...(await accentTones()).values(),
			undefined,
		]);
		expect(await settings(dir)).toMatchObject({ initial: "W", accent: "moss" });
	});

	it("asks for a hex color when you pick a custom accent", async () => {
		const dir = await tempDir();
		const prompter = new FakePrompter({
			"--initial": "B",
			"--accent": ["custom", "#C0FFEE"],
		});
		const result = await cli(["add", "icon"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(["--initial", "--accent", "--accent"]);
		expect(await settings(dir)).toMatchObject({ accent: "#c0ffee" });
	});

	it("doesn't ask again for values saved in bartleby.toml", async () => {
		const dir = await tempDir();
		await cli(["add", "icon", "--initial", "B", "--accent", "teal"], {
			cwd: dir,
		});
		const prompter = new FakePrompter();
		const result = await cli(["add", "icon"], { cwd: dir, prompter });
		expect(prompter.asked).toEqual([]);
		expect(result.stdout).toBe(
			[
				...files.map((file) => `Left icons/${file} as it is (no changes)`),
				"Left bartleby.toml as it is (no changes)",
				"",
			].join("\n"),
		);
	});

	it("reports that a changed icon changes the PNGs' contents", async () => {
		const dir = await tempDir();
		await cli(["add", "icon", "--initial", "B", "--accent", "teal"], {
			cwd: dir,
		});
		const result = await cli(["add", "icon", "--initial", "C", "--force"], {
			cwd: dir,
		});
		expect(result.stdout).toBe(
			[
				"Replaced icons/favicon.svg (adds 1 line and removes 1 line)",
				"Replaced icons/favicon.png (changes its contents)",
				"Replaced icons/apple-touch-icon.png (changes its contents)",
				"Updated bartleby.toml (saves initial)",
				"",
			].join("\n"),
		);
	});

	it("asks about an accent with low contrast before it writes, and lets you pick another", async () => {
		const dir = await tempDir();
		const question =
			"With this accent, the letter's contrast with #333333 is 1.3:1, below 4.5:1, so it might be hard to read. Use it anyway?";
		const args = ["add", "icon", "--initial", "B", "--accent", "#333"];
		const picks = new FakePrompter({ [question]: "no", "--accent": "moss" });
		const picked = await cli(args, { cwd: dir, prompter: picks });
		expect(picks.asked).toEqual([question, "--accent"]);
		expect(picks.offered[question]).toBe("no");
		expect(picked.stderr).toBe("");
		expect(await settings(dir)).toMatchObject({ accent: "moss" });

		const keeps = new FakePrompter({ [question]: "yes" });
		const other = await tempDir();
		const kept = await cli(args, { cwd: other, prompter: keeps });
		expect(kept.stderr).toBe("");
		expect(await settings(other)).toMatchObject({ accent: "#333333" });
	});

	it("warns about low contrast when it can't ask, with a command that replaces the icons", async () => {
		const dir = await tempDir();
		const result = await cli(
			[
				"add",
				"icon",
				"--initial",
				"B",
				"--accent",
				"#333",
				"--out",
				"my icons",
			],
			{
				cwd: dir,
			},
		);
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: the letter's contrast with #333333 is 1.3:1, below 4.5:1, so it might be hard to read. For a clearer icon, pick a lighter accent and replace these icons, as in bartleby add icon --accent moss --force.\n",
		);
		expect(result.stdout).toMatch(/^Wrote my icons\/favicon\.svg\n/);

		// The directory is saved, so the command finds the icons again.
		const fix = ["--accent", "moss", "--force"];
		await cli(["add", "icon", ...fix], { cwd: dir });
		expect(await read(dir, "my icons/favicon.svg")).toContain('fill="#8db872"');
	});

	it.each([
		[
			"AB",
			2,
			/^Could not use "AB" as the initial: it should be exactly one letter/,
		],
		[
			"Ж",
			1,
			/^Could not draw "Ж" on the icon: the bundled Charter font doesn't have that letter/,
		],
	])("rejects the initial %j", async (initial, code, message) => {
		const dir = await tempDir();
		const result = await cli(
			["add", "icon", "--initial", initial, "--accent", "blue"],
			{
				cwd: dir,
			},
		);
		expect(result.code).toBe(code);
		expect(result.stderr).toMatch(message);
	});

	it("rejects an accent that is neither a name nor a hex color", async () => {
		const dir = await tempDir();
		const result = await cli(
			["add", "icon", "--initial", "B", "--accent", "wax"],
			{
				cwd: dir,
			},
		);
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(
			/^Could not use "wax" as the accent: it isn't one of blue, coral, moss, teal, or plum, or a hex color\./,
		);
	});

	it.each([
		[
			'initial = "BB"\n',
			/^Could not use initial = "BB" from bartleby\.toml: it should be one letter/,
		],
		[
			'accent = "wax"\n',
			/^Could not use accent = "wax" from bartleby\.toml: it should be an accent name or a hex color/,
		],
	])("reports a bad saved value: %j", async (toml, message) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), toml);
		const flags = toml.startsWith("initial")
			? ["--accent", "blue"]
			: ["--initial", "B"];
		const result = await cli(["add", "icon", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(message);
	});
});
