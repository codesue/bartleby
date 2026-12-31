import { PassThrough } from "node:stream";
import type { ReadStream, WriteStream } from "node:tty";
import { stripVTControlCharacters } from "node:util";
import { describe, expect, it } from "vitest";
import { colorTile } from "../src/color.js";
import { BartlebyError, EXIT_USAGE } from "../src/errors.js";
import {
	ClackPrompter,
	clackOption,
	createPrompter,
	NonInteractivePrompter,
} from "../src/prompter.js";

describe("NonInteractivePrompter", () => {
	it("outside a terminal, a missing value is a usage error naming the flag", async () => {
		const error = await new NonInteractivePrompter()
			.text({ message: "Name?", flag: "--name" })
			.catch((e) => e);
		expect(error).toBeInstanceOf(BartlebyError);
		expect(error.exitCode).toBe(EXIT_USAGE);
		expect(error.message).toBe(
			"Missing a value for --name: Bartleby only asks questions when it runs in a terminal.\n" +
				"Pass --name with a value, or run the command in a terminal.",
		);
	});

	it("outside a terminal, a missing choice is a usage error naming the flag", async () => {
		const error = await new NonInteractivePrompter()
			.select({
				message: "Accent?",
				flag: "--accent",
				options: [{ value: "blue" }],
			})
			.catch((e) => e);
		expect(error.what).toBe("Missing a value for --accent");
	});
});

describe("createPrompter", () => {
	it("asks only when both stdin and stdout are terminals", () => {
		expect(createPrompter({ isTTY: true }, { isTTY: true })).toBeInstanceOf(
			ClackPrompter,
		);
		expect(createPrompter({ isTTY: true }, { isTTY: false })).toBeInstanceOf(
			NonInteractivePrompter,
		);
		expect(createPrompter({}, { isTTY: true })).toBeInstanceOf(
			NonInteractivePrompter,
		);
	});
});

describe("clackOption", () => {
	const moss = { value: "moss", hint: "#8db872", color: "#8db872" };

	it("puts a tile of the color before the name", () => {
		expect(clackOption(moss, true)).toEqual({
			value: "moss",
			hint: "#8db872",
			label: `${colorTile("#8db872")} moss`,
		});
	});

	it("shows only the name when the terminal can't show the color", () => {
		expect(clackOption(moss, false)).toEqual({
			value: "moss",
			hint: "#8db872",
		});
	});

	it("leaves an option with no color as it is", () => {
		const custom = { value: "custom", label: "A custom hex color" };
		expect(clackOption(custom, true)).toEqual(custom);
	});
});

describe("ClackPrompter", () => {
	/** Asks for a value for each flag, presses Enter, and returns what the terminal shows. */
	async function ask(
		prompter: ClackPrompter,
		stdin: PassThrough,
		flag: string,
	) {
		const answer = prompter.text({
			message: `${flag}?`,
			flag,
			initialValue: "x",
		});
		stdin.write("\r");
		await answer;
	}

	function terminal() {
		const stdin = new PassThrough();
		const stdout = new PassThrough({ encoding: "utf8" });
		const prompter = new ClackPrompter(
			stdin as unknown as ReadStream,
			stdout as unknown as WriteStream,
		);
		const shown = () => stripVTControlCharacters(stdout.read() ?? "");
		return { prompter, stdin, shown };
	}

	it("puts a heading before each step, and ends the group after it", async () => {
		const { prompter, stdin, shown } = terminal();
		prompter.startSteps(["--name", "--tagline", "--accent"]);
		await ask(prompter, stdin, "--name");
		expect(shown()).toMatch(/^┌ {2}Step 1 of 2: The project\n│\n/);
		await ask(prompter, stdin, "--tagline");
		expect(shown()).not.toContain("Step");
		await ask(prompter, stdin, "--accent");
		expect(shown()).toMatch(/^└\n\n┌ {2}Step 2 of 2: The project page\n│\n/);
		prompter.endSteps();
		expect(shown()).toBe("└\n\n");
		prompter.endSteps();
		expect(shown()).toBe("");
	});

	it("takes the default on Enter alone, and what someone types in its place", async () => {
		for (const [typed, expected] of [
			["", "."],
			["demo", "demo"],
		]) {
			const { prompter, stdin } = terminal();
			const answer = prompter.text({
				message: "Where?",
				flag: "path",
				defaultValue: ".",
				validate: (value) => (value ? undefined : "Type a value."),
			});
			stdin.write(`${typed}\r`);
			expect(await answer).toBe(expected);
		}
	});

	it("shows no heading when there's only one step", async () => {
		const { prompter, stdin, shown } = terminal();
		prompter.startSteps(["--initial", "--accent"]);
		await ask(prompter, stdin, "--initial");
		expect(shown()).toMatch(/^│\n/);
	});
});
