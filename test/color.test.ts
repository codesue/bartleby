import { PassThrough } from "node:stream";
import { WriteStream } from "node:tty";
import { describe, expect, it } from "vitest";
import { colorTile, showsHexColors, withoutGreen } from "../src/color.js";

describe("showsHexColors", () => {
	const shows = (env: NodeJS.ProcessEnv) =>
		showsHexColors(WriteStream.prototype, env);
	const terminal = { TERM: "xterm-256color" };

	it("is true in a terminal that shows any hex color", () => {
		expect(shows({ ...terminal, COLORTERM: "truecolor" })).toBe(true);
		expect(
			shows({
				...terminal,
				TERM_PROGRAM: "Apple_Terminal",
				COLORTERM: "truecolor",
			}),
		).toBe(true);
	});

	it("is false in a terminal with fewer colors", () => {
		expect(shows({ ...terminal, TERM_PROGRAM: "Apple_Terminal" })).toBe(false);
	});

	it("is false with NO_COLOR", () => {
		expect(shows({ ...terminal, COLORTERM: "truecolor", NO_COLOR: "1" })).toBe(
			false,
		);
	});
});

describe("colorTile", () => {
	it("is a block of the color, and resets only the background", () => {
		expect(colorTile("#8db872")).toBe("\x1b[48;2;141;184;114m   \x1b[49m");
	});
});

describe("withoutGreen", () => {
	it("leaves out green, and keeps the other colors", () => {
		const stream = new PassThrough({ encoding: "utf8" });
		const output = withoutGreen(stream as unknown as WriteStream);
		output.write("\x1b[36mcyan\x1b[39m \x1b[32mgreen\x1b[39m");
		expect(stream.read()).toBe("\x1b[36mcyan\x1b[39m green\x1b[39m");
	});

	it("passes events and properties through", () => {
		const stream = new PassThrough();
		const output = withoutGreen(stream as unknown as WriteStream);
		const resize = () => {};
		output.on("resize", resize);
		expect(stream.listenerCount("resize")).toBe(1);
		output.off("resize", resize);
		expect(stream.listenerCount("resize")).toBe(0);
		expect(output.writable).toBe(true);
	});
});
