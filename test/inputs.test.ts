import { describe, expect, it } from "vitest";
import { pagesAddress, pageUrl } from "../src/inputs.js";

describe("pageUrl", () => {
	it.each([
		["https://you.github.io/project", "https://you.github.io/project/"],
		["https://you.github.io/project/", "https://you.github.io/project/"],
		["https://example.com", "https://example.com/"],
		["  https://Example.com/a/b  ", "https://example.com/a/b/"],
		["https://example.com/index.html", "https://example.com/index.html"],
	])("reads %j as %j", (value, url) => {
		expect(pageUrl(value)).toBe(url);
	});
});

describe("pagesAddress", () => {
	it.each([
		[
			"https://github.com/codesue/bartleby",
			"https://codesue.github.io/bartleby/",
		],
		[
			"https://github.com/CodeSue/Bartleby.git",
			"https://codesue.github.io/Bartleby/",
		],
		[
			"https://github.com/codesue/codesue.github.io",
			"https://codesue.github.io/",
		],
	])("gives %j the address %j", (repository, address) => {
		expect(pagesAddress(repository)).toBe(address);
	});

	it.each([
		"https://gitlab.com/codesue/bartleby",
		"https://github.com/codesue",
		"not an address",
	])("gives %j no address", (repository) => {
		expect(pagesAddress(repository)).toBeUndefined();
	});
});
