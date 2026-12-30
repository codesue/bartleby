import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { assetPath } from "../../src/paths.js";
import { cli, snapshotTree, tempDir } from "../helpers.js";

const master = () => readFile(assetPath("bartleby.css"));

/** The web fonts and their licenses. Charter's OTF is only for drawing icons, so it stays out. */
const FONTS = [
	"Charter-LICENSE.txt",
	"Charter-Regular.woff2",
	"HankenGrotesk-Italic-Latin.woff2",
	"HankenGrotesk-Italic-LatinExt.woff2",
	"HankenGrotesk-Latin.woff2",
	"HankenGrotesk-LatinExt.woff2",
	"HankenGrotesk-OFL.txt",
	"IBMPlexMono-Medium-Latin1.woff2",
	"IBMPlexMono-Medium-Latin2.woff2",
	"IBMPlexMono-Medium-Latin3.woff2",
	"IBMPlexMono-Medium-Pi.woff2",
	"IBMPlexMono-OFL.txt",
	"IBMPlexMono-Regular-Latin1.woff2",
	"IBMPlexMono-Regular-Latin2.woff2",
	"IBMPlexMono-Regular-Latin3.woff2",
	"IBMPlexMono-Regular-Pi.woff2",
];

describe("bartleby add styles", () => {
	it("copies the styles, fonts, and script into styles/", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Wrote styles/bartleby.css",
				"Wrote styles/fonts.css",
				"Wrote styles/copy-buttons.js",
				...FONTS.map((file) => `Wrote styles/fonts/${file}`),
				"Wrote bartleby.toml (saves styles_directory)",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await readFile(path.join(dir, "styles/bartleby.css"))).toEqual(
			await master(),
		);
		for (const file of ["fonts.css", "copy-buttons.js"])
			expect(await readFile(path.join(dir, "styles", file))).toEqual(
				await readFile(assetPath(file)),
			);
		for (const file of FONTS)
			expect(await readFile(path.join(dir, "styles/fonts", file))).toEqual(
				await readFile(assetPath("fonts", file)),
			);
	});

	it("ships exactly the web fonts that fonts.css uses", async () => {
		const css = await readFile(assetPath("fonts.css"), "utf8");
		const used = [...css.matchAll(/url\("fonts\/([^"]+)"\)/g)].map((m) => m[1]);
		const shipped = await readdir(assetPath("fonts"));
		expect(used.sort()).toEqual(
			shipped.filter((file) => file.endsWith(".woff2")).sort(),
		);
	});

	it("uses every font family from fonts.css in bartleby.css", async () => {
		const fonts = await readFile(assetPath("fonts.css"), "utf8");
		const styles = (await master()).toString();
		const stacks = [...styles.matchAll(/--font-\w+:([^;]+);/g)].join(" ");
		for (const [, family = ""] of fonts.matchAll(/font-family: ([^;]+);/g))
			expect(stacks).toContain(family);
	});

	it("writes to public/ when the project has one", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "public"));
		const result = await cli(["add", "styles"], { cwd: dir });
		expect(result.stdout).toMatch(
			/^Wrote public\/bartleby\.css\nWrote public\/fonts\.css\nWrote public\/copy-buttons\.js\nWrote public\/fonts\//,
		);
	});

	it("saves the directory relative to the project, and uses it again", async () => {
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

	it("refuses an empty --out, instead of writing into the top-level directory", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "styles", "--out", ""], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Could not use the value of --out: it's empty.\nPass --out with a directory, such as --out public, or leave it out.\n",
		);
		expect((await snapshotTree(dir)).size).toBe(0);
	});

	it("saves the project's top-level directory as a dot", async () => {
		const dir = await tempDir();
		await cli(["add", "styles", "--out", "."], { cwd: dir });
		expect(await readFile(path.join(dir, "bartleby.toml"), "utf8")).toContain(
			'styles_directory = "."\n',
		);
	});
});
