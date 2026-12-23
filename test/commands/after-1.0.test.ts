// How commands treat a project's version range once Bartleby is past 1.0.
import { describe, expect, it, vi } from "vitest";
import { cli } from "../helpers.js";
import { project, read, WORKFLOW } from "../project.js";

vi.mock(import("../../src/paths.js"), async (importOriginal) => ({
	...(await importOriginal()),
	packageVersion: () => "1.1.0",
}));

describe("Bartleby 1.1.0", () => {
	it("finds no problem with a workflow that runs ^1.0.0", async () => {
		const cwd = await project("^1.0.0");
		const result = await cli(["check"], { cwd });
		expect(result.stdout).toMatch(/^No problems found\./);
		expect(result.code).toBe(0);
	});

	it("leaves ^1.0.0 as it is in update", async () => {
		const cwd = await project("^1.0.0");
		const before = await read(cwd, WORKFLOW);
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(0);
		expect(await read(cwd, WORKFLOW)).toBe(before);
	});

	it("retires a project whose workflow runs ^1.0.0", async () => {
		const cwd = await project("^1.0.0");
		const result = await cli(
			["retire", "--repository", "https://github.com/codesue/demo"],
			{ cwd },
		);
		expect(result.stderr).toBe("");
		expect(result.code).toBe(0);
	});

	it("still counts a 0.x range as a problem", async () => {
		const cwd = await project("^0.9.0");
		const result = await cli(["check"], { cwd });
		expect(result.stdout).toContain(
			"runs Bartleby ^0.9.0, which doesn't include 1.1.0.",
		);
		expect(result.code).toBe(1);
	});
});
