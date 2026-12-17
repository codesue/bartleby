import { describe, expect, it } from "vitest";
import { SLUG_LIMIT, slugify } from "../src/slug.js";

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
		["日本語のタイトル", "日本語のタイトル"],
		// The voiced mark in ガ and the vowel signs in Hindi stay.
		["ガイド: 始め方", "ガイド-始め方"],
		["हिन्दी में शीर्षक", "हिन्दी-में-शीर्षक"],
		["Ελληνικά Νέα", "ελληνικά-νέα"],
		["!!!", ""],
	])("%j gives %j", (title, slug) => {
		expect(slugify(title)).toBe(slug);
	});

	it("cuts a long slug at the last hyphen that fits", () => {
		const title =
			"A very long title that keeps going well past what a file name should hold";
		const slug = slugify(title);
		expect(slug).toBe(
			"a-very-long-title-that-keeps-going-well-past-what-a-file",
		);
		expect(slug.length).toBeLessThanOrEqual(SLUG_LIMIT);
	});

	it("cuts a long slug with no hyphens at the limit", () => {
		expect([...slugify("字".repeat(100))]).toHaveLength(SLUG_LIMIT);
	});
});
