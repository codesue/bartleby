import { describe, expect, it } from "vitest";
import { BartlebyError } from "../src/errors.js";
import { errors } from "../src/messages.js";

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

	describe.each(Object.entries(errors))("errors.%s", (_name, make) => {
		const error = (make as (...args: string[]) => BartlebyError)(
			...Array(make.length).fill("VALUE"),
		);

		it("says what happened, why, and what to do next", () => {
			expect(error).toBeInstanceOf(BartlebyError);
			expect(error.why).not.toMatch(/\.$/);
			expect(error.next).toMatch(/[.?]$/);
		});

		// An error such as "Could not check this folder" has no value to name.
		if (make.length > 0)
			it("names the value in what happened", () => {
				expect(error.what).toContain("VALUE");
			});
	});
});
