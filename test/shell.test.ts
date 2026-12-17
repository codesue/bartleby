import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { shellQuote } from "../src/shell.js";

describe("shellQuote", () => {
	it("leaves a plain path as it is", () => {
		expect(shellQuote("dead-letter-office/0.1.0/release-notes.md")).toBe(
			"dead-letter-office/0.1.0/release-notes.md",
		);
	});

	// sh only exists on macOS and Linux.
	if (process.platform !== "win32")
		it.each([
			"cost$HOME",
			"it's mine",
			"two  spaces",
			'"quoted"',
			"back`tick`",
			"a\\b",
			"*.md",
		])("gives %j back exactly when sh reads it", (text) => {
			const echoed = execFileSync("sh", [
				"-c",
				`printf '%s' ${shellQuote(text)}`,
			]);
			expect(echoed.toString()).toBe(text);
		});
});
