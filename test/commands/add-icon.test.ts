import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { problems, questions } from "../../src/messages.js";
import type { SelectQuestion, TextQuestion } from "../../src/prompter.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const files = ["favicon.svg", "favicon.png", "apple-touch-icon.png"];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const settings = async (dir: string) => parse(await read(dir, "bartleby.toml"));

describe("bartleby add icon", () => {
	it("writes the favicons to icons/ and saves the initial and accent", async () => {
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
				"Wrote bartleby.toml (saves initial and accent)",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await read(dir, "icons/favicon.svg")).toContain('fill="#8db872"');
		expect(await settings(dir)).toEqual({ initial: "B", accent: "moss" });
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

	it("keeps a letter whose capital isn't one letter, such as ß", async () => {
		const dir = await tempDir();
		const result = await cli(
			["add", "icon", "--initial", "ß", "--accent", "blue"],
			{
				cwd: dir,
			},
		);
		expect(result.code).toBe(0);
		expect(await settings(dir)).toMatchObject({ initial: "ß" });
	});

	it("capitalizes a saved lowercase initial and saves the capital", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'initial = "b"\n');
		const result = await cli(["add", "icon", "--accent", "blue"], {
			cwd: dir,
		});
		expect(result.stdout).toMatch(
			/\nUpdated bartleby\.toml \(saves initial and accent\)\n$/,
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

	it("writes to the folder named by --out", async () => {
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
		expect(validate?.("AB")).toBe(problems.notOneLetter);
		expect(validate?.("ß")).toBeUndefined();
		expect(validate?.("Ж")).toBe(problems.notInCharter);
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

	it("says a changed icon changes the PNGs' contents", async () => {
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

	it("warns about low contrast and still writes the files", async () => {
		const dir = await tempDir();
		const result = await cli(
			["add", "icon", "--initial", "B", "--accent", "#333"],
			{
				cwd: dir,
			},
		);
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: the letter's contrast with #333333 is 1.3:1, below 4.5:1, so it may be hard to read. Pick a lighter --accent for a clearer icon.\n",
		);
		expect(result.stdout).toMatch(/^Wrote icons\/favicon\.svg\n/);
	});

	it("names --initial when it's missing outside a terminal", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "icon", "--accent", "blue"], {
			cwd: dir,
		});
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Missing a value for --initial: Bartleby only asks questions when it runs in a terminal.\nPass --initial with a value, or run the command in a terminal.\n",
		);
	});

	it("names --accent when it's missing outside a terminal", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "icon", "--initial", "B"], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Missing a value for --accent/);
	});

	it.each([
		[
			"AB",
			2,
			/^Could not use "AB" as the initial: it should be exactly one letter/,
		],
		["7", 2, /^Could not use "7" as the initial/],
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
	])("explains a bad saved value: %j", async (toml, message) => {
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
