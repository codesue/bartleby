import { describe, expect, it } from "vitest";
import { slugify } from "../src/slug.js";

describe("slugify", () => {
	it.each([
		[
			"npm won't ship a file named .gitignore",
			"npm-wont-ship-a-file-named-gitignore",
		],
		["Hello, World!", "hello-world"],
		["Crème brûlée à la façon de Zoë", "creme-brulee-a-la-facon-de-zoe"],
		[
			"Smørrebrød, Straße, Œuvre and Æsir",
			"smorrebrod-strasse-oeuvre-and-aesir",
		],
		["Łódź, Đakovo, Guðrún and Þórr", "lodz-dakovo-gudrun-and-thorr"],
		["It’s the user’s call", "its-the-users-call"],
		["Node.js 24.1 and v0.1.0-rc.0", "node-js-24-1-and-v0-1-0-rc-0"],
		["C++ & Rust: a comparison", "c-rust-a-comparison"],
		["---Dashes---everywhere---", "dashes-everywhere"],
		["ＦＵＬＬ width", "full-width"],
		["2026: the year in review", "2026-the-year-in-review"],
		["日本語のタイトル", ""],
		["!!!", ""],
	])("%j gives %j", (title, slug) => {
		expect(slugify(title)).toBe(slug);
	});
});
