import { describe, expect, it } from "vitest";
import { BartlebyError } from "../src/errors.js";
import { errors } from "../src/messages.js";

/** What to pass the errors that take a list. The others take only text. */
const LISTS: Record<string, unknown[]> = {
	missingValues: [["VALUE"]],
	missingSettings: ["VALUE", ["VALUE"]],
	missingPageSettings: ["VALUE", ["VALUE"]],
	wouldLoseEdits: [["VALUE"], ["VALUE"], ["VALUE"], ["VALUE"]],
	deleteFirst: [["VALUE"], ["VALUE"]],
	brokenLinks: [[{ file: "VALUE", line: 1, url: "VALUE", to: "VALUE" }]],
};

describe("BartlebyError", () => {
	it("needs what happened, why, and the next step", () => {
		expect(() => new BartlebyError("", "why", "next")).toThrow(TypeError);
		expect(() => new BartlebyError("what", " ", "next")).toThrow(TypeError);
		expect(() => new BartlebyError("what", "why", "")).toThrow(TypeError);
	});

	it("prints what and why on one line, and the next step on the next", () => {
		expect(
			new BartlebyError("Could not do it", "the reason", "Do this.").message,
		).toBe("Could not do it: the reason.\nDo this.");
	});

	describe.each(Object.entries(errors))("errors.%s", (name, make) => {
		const error = (make as (...args: unknown[]) => BartlebyError)(
			...(LISTS[name] ?? Array(make.length).fill("VALUE")),
		);

		it("covers what happened, why, and what to do next", () => {
			expect(error).toBeInstanceOf(BartlebyError);
			expect(error.why).not.toMatch(/\.$/);
			expect(error.next).toMatch(/[.?]$/);
		});

		// An error such as "Could not check this directory" has no value to name.
		if (make.length > 0)
			it("names the value in what happened", () => {
				expect(error.what).toContain("VALUE");
			});
	});
});
