import { describe, expect, it } from "vitest";
import {
	hasInvalidName,
	packageRepositoryName,
	pagesAddress,
	releaseLink,
	repositoryName,
} from "../src/github.js";

describe("pagesAddress", () => {
	it.each([
		[
			"https://github.com/codesue/bartleby",
			"https://codesue.github.io/bartleby/",
		],
		[
			"https://www.github.com/codesue/bartleby",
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

describe("hasInvalidName", () => {
	it.each([
		"https://github.com/me/x;ls",
		"https://github.com/me&ls/x",
		"https://github.com/me/$(ls)",
	])("is true for %j, which has no name to put in a command", (repository) => {
		expect(hasInvalidName(repository)).toBe(true);
		expect(repositoryName(repository)).toBeUndefined();
	});

	it.each([
		"https://github.com/me_co/sketch.js.git",
		"https://github.com/me/x/tree/main?tab=readme;ls",
		"https://gitlab.com/me/x;ls",
	])("is false for %j", (repository) => {
		expect(hasInvalidName(repository)).toBe(false);
	});
});

describe("releaseLink", () => {
	it.each([
		"https://github.com/codesue/bartleby",
		"https://github.com/codesue/bartleby/",
		"https://github.com/codesue/bartleby.git",
	])("links %j to the release for its tag", (repository) => {
		expect(releaseLink(repository, "0.1.0")).toBe(
			"https://github.com/codesue/bartleby/releases/tag/v0.1.0",
		);
	});

	it.each([
		"https://gitlab.com/codesue/bartleby",
		"https://codeberg.org/codesue/bartleby",
		"https://github.com/codesue",
	])("gives %j no link", (repository) => {
		expect(releaseLink(repository, "0.1.0")).toBeUndefined();
	});
});

describe("packageRepositoryName", () => {
	it.each([
		"codesue/sketch.js",
		"github:codesue/sketch.js",
		"https://github.com/codesue/sketch.js",
		"git+https://github.com/codesue/sketch.js.git",
		"git://github.com/codesue/sketch.js.git",
		"git+ssh://git@github.com/codesue/sketch.js.git",
		"git@github.com:codesue/sketch.js.git",
	])("reads %j, as text or in an object", (written) => {
		const read = { written, name: "codesue/sketch.js" };
		expect(packageRepositoryName(written)).toEqual(read);
		expect(packageRepositoryName({ type: "git", url: written })).toEqual(read);
	});

	it.each(["gitlab:codesue/demo", "https://gitlab.com/codesue/demo"])(
		"finds no GitHub name in %j",
		(written) => {
			expect(packageRepositoryName(written).name).toBeUndefined();
		},
	);
});
