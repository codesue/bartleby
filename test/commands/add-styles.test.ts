import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assetPath } from "../../src/paths.js";
import { cli, snapshotTree, tempDir } from "../helpers.js";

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
				"Wrote bartleby.toml (saves styles_directory)",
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

	it("saves the folder relative to the project, and uses it again", async () => {
		const dir = await tempDir();
		const out = path.join(dir, "docs", "styles");
		await cli(["add", "styles", "--out", out], { cwd: dir });
		expect(await readFile(path.join(dir, "bartleby.toml"), "utf8")).toContain(
			'styles_directory = "docs/styles"\n',
		);
		const again = await cli(["add", "styles"], { cwd: dir });
		expect(again.stdout).toMatch(
			/^Left docs\/styles\/bartleby\.css as it is \(no changes\)\n/,
		);
	});

	it("refuses an empty --out, instead of writing into the top folder", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles", "--out", ""], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Could not use the value of --out: it's empty.\nPass --out with a folder, such as --out public, or leave it out.\n",
		);
		expect((await snapshotTree(dir)).size).toBe(0);
	});

	it("saves the project's top folder as a dot", async () => {
		const dir = await tempDir();
		await cli(["add", "styles", "--out", "."], { cwd: dir });
		expect(await readFile(path.join(dir, "bartleby.toml"), "utf8")).toContain(
			'styles_directory = "."\n',
		);
	});
});
