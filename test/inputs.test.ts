import { describe, expect, it } from "vitest";
import { pageUrl } from "../src/inputs.js";

describe("pageUrl", () => {
	it.each([
		["https://you.github.io/project", "https://you.github.io/project/"],
		["https://you.github.io/project/", "https://you.github.io/project/"],
		["https://example.com", "https://example.com/"],
		["  https://Example.com/a/b  ", "https://example.com/a/b/"],
		["https://example.com/index.html", "https://example.com/index.html"],
		["https://you.github.io/sketch.js", "https://you.github.io/sketch.js/"],
	])("reads %j as %j", (value, url) => {
		expect(pageUrl(value)).toBe(url);
	});
});
