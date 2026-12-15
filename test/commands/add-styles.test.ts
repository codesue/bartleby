import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assetPath } from "../../src/paths.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const master = () => readFile(assetPath("bartleby.css"));

describe("bartleby add styles", () => {
	it("copies bartleby.css into the current folder", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result).toEqual({
			code: 0,
			stdout: "Wrote bartleby.css\n",
			stderr: "",
		});
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
	});

	it("writes to --out, creating the folder", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles", "--out", "public/styles"], {
			cwd: dir,
		});
		expect(result.stdout).toBe("Wrote public/styles/bartleby.css\n");
		expect(
			await readFile(path.join(dir, "public/styles/bartleby.css")),
		).toEqual(await master());
	});

	it("asks before replacing an edited copy in a terminal", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.css"), "/* edited */");
		const lines = (await master()).toString().trimEnd().split("\n").length;
		const prompter = new FakePrompter({
			[`bartleby.css already exists. Replacing it adds ${lines} lines and removes 1 line. Replace it?`]: true,
		});
		const result = await cli(["add", "styles"], { cwd: dir, prompter });
		expect(result.stdout).toBe(
			`Replaced bartleby.css (adds ${lines} lines and removes 1 line)\n`,
		);
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
	});

	it("keeps an edited copy outside a terminal unless --force is passed", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.css"), "/* edited */");

		const kept = await cli(["add", "styles"], { cwd: dir });
		expect(kept.stdout).toBe(
			"Skipped bartleby.css (exists; use --force to replace it)\n",
		);
		expect(await readFile(path.join(dir, "bartleby.css"), "utf8")).toBe(
			"/* edited */",
		);

		const forced = await cli(["add", "styles", "--force"], { cwd: dir });
		expect(forced.stdout).toMatch(
			/^Replaced bartleby\.css \(adds \d+ lines and removes 1 line\)\n$/,
		);
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
	});
});
