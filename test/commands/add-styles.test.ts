import { mkdir, readFile, writeFile } from "node:fs/promises";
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
	it("copies bartleby.css, fonts.css, and the fonts into styles/", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Wrote styles/bartleby.css",
				"Wrote styles/fonts.css",
				...FONTS.map((file) => `Wrote styles/fonts/${file}`),
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await readFile(path.join(dir, "styles/bartleby.css"))).toEqual(
			await master(),
		);
		expect(await readFile(path.join(dir, "styles/fonts.css"))).toEqual(
			await readFile(assetPath("fonts.css")),
		);
		for (const file of FONTS)
			expect(await readFile(path.join(dir, "styles/fonts", file))).toEqual(
				await readFile(assetPath("fonts", file)),
			);
	});

	it("writes to public/ when the project has one", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "public"));
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result.stdout).toMatch(
			/^Wrote public\/bartleby\.css\nWrote public\/fonts\.css\nWrote public\/fonts\//,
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
		await mkdir(path.join(dir, "styles"));
		await writeFile(path.join(dir, "styles/bartleby.css"), "/* edited */");
		const lines = (await master()).toString().trimEnd().split("\n").length;
		const prompter = new FakePrompter({
			[`styles/bartleby.css already exists. Replacing it adds ${lines} lines and removes 1 line. Replace it?`]:
				"yes",
		});
		const result = await cli(["add", "styles"], { cwd: dir, prompter });
		expect(result.stdout).toMatch(
			new RegExp(
				`^Replaced styles/bartleby\\.css \\(adds ${lines} lines and removes 1 line\\)\nWrote styles/fonts\\.css\n`,
			),
		);
		expect(await readFile(path.join(dir, "styles/bartleby.css"))).toEqual(
			await master(),
		);
	});

	it("keeps an edited copy outside a terminal unless --force is passed", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "styles"));
		await writeFile(path.join(dir, "styles/bartleby.css"), "/* edited */");

		const kept = await cli(["add", "styles"], { cwd: dir });
		expect(kept.stdout).toMatch(
			/^Skipped styles\/bartleby\.css \(exists; use --force to replace it\)\n/,
		);
		expect(await readFile(path.join(dir, "styles/bartleby.css"), "utf8")).toBe(
			"/* edited */",
		);

		const forced = await cli(["add", "styles", "--force"], { cwd: dir });
		expect(forced.stdout).toMatch(
			/^Replaced styles\/bartleby\.css \(adds \d+ lines and removes 1 line\)\n/,
		);
		expect(await readFile(path.join(dir, "styles/bartleby.css"))).toEqual(
			await master(),
		);
	});
});
