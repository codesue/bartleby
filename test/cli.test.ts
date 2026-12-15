import { describe, expect, it } from "vitest";
import { packageVersion } from "../src/paths.js";
import { cli, tempDir } from "./helpers.js";

describe("bartleby", () => {
	it("prints its version", async () => {
		const result = await cli(["--version"], { cwd: await tempDir() });
		expect(result).toEqual({
			code: 0,
			stdout: `${packageVersion()}\n`,
			stderr: "",
		});
	});

	it("prints help with exit code 0", async () => {
		const result = await cli(["--help"], { cwd: await tempDir() });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("A copy clerk for your projects.");
		expect(result.stdout).toContain("add");
	});

	it("uses exit code 2 for an unknown option", async () => {
		const result = await cli(["add", "styles", "--nope"], {
			cwd: await tempDir(),
		});
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("unknown option '--nope'");
	});

	it("uses exit code 2 for an unknown command", async () => {
		const result = await cli(["scrivener"], { cwd: await tempDir() });
		expect(result.code).toBe(2);
	});

	it("uses exit code 2 when add is given no part", async () => {
		const result = await cli(["add"], { cwd: await tempDir() });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("styles");
	});

	it("uses exit code 2 and shows help when no command is given", async () => {
		const result = await cli([], { cwd: await tempDir() });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain("Usage: bartleby");
	});
});
