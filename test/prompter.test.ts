import { describe, expect, it } from "vitest";
import { BartlebyError, EXIT_USAGE } from "../src/errors.js";
import {
	ClackPrompter,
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
