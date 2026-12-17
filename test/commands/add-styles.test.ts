import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assetPath } from "../../src/paths.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const master = () => readFile(assetPath("bartleby.css"));

/** The web fonts and their licenses. Charter's OTF is only for drawing icons, so it stays out. */
const FONTS = [
	"Charter-LICENSE.txt",
	"Charter-Regular.woff2",
	"HankenGrotesk-Italic.woff2",
	"HankenGrotesk-OFL.txt",
	"HankenGrotesk.woff2",
	"IBMPlexMono-Medium.woff2",
	"IBMPlexMono-OFL.txt",
	"IBMPlexMono-Regular.woff2",
];

describe("bartleby add styles", () => {
	it("copies bartleby.css, fonts.css, and the fonts into the current folder", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Wrote bartleby.css",
				"Wrote fonts.css",
				...FONTS.map((file) => `Wrote fonts/${file}`),
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
		expect(await readFile(path.join(dir, "fonts.css"))).toEqual(
			await readFile(assetPath("fonts.css")),
		);
		for (const file of FONTS)
			expect(await readFile(path.join(dir, "fonts", file))).toEqual(
				await readFile(assetPath("fonts", file)),
			);
	});

	it("writes to --out, creating the folder", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles", "--out", "public/styles"], {
			cwd: dir,
		});
		expect(result.stdout).toMatch(
			/^Wrote public\/styles\/bartleby\.css\nWrote public\/styles\/fonts\.css\nWrote public\/styles\/fonts\//,
		);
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
		expect(result.stdout).toMatch(
			new RegExp(
				`^Replaced bartleby\\.css \\(adds ${lines} lines and removes 1 line\\)\nWrote fonts\\.css\n`,
			),
		);
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
	});

	it("keeps an edited copy outside a terminal unless --force is passed", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.css"), "/* edited */");

		const kept = await cli(["add", "styles"], { cwd: dir });
		expect(kept.stdout).toMatch(
			/^Skipped bartleby\.css \(exists; use --force to replace it\)\n/,
		);
		expect(await readFile(path.join(dir, "bartleby.css"), "utf8")).toBe(
			"/* edited */",
		);

		const forced = await cli(["add", "styles", "--force"], { cwd: dir });
		expect(forced.stdout).toMatch(
			/^Replaced bartleby\.css \(adds \d+ lines and removes 1 line\)\n/,
		);
		expect(await readFile(path.join(dir, "bartleby.css"))).toEqual(
			await master(),
		);
	});
});
