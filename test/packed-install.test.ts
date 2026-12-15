// Packs Bartleby with npm pack, installs the result into an empty folder and
// runs it, to catch files left out of the package. Run with: npm run test:packed
// The package file is left in .packed/ so CI can save it with the run.
import { execSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { packageRoot, packageVersion } from "../src/paths.js";
import { tempDir } from "./helpers.js";

const packed = path.join(packageRoot, ".packed");

function sh(command: string, cwd: string): string {
	return execSync(command, {
		cwd,
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
}

interface PackResult {
	filename: string;
	files: { path: string }[];
}

let pack: PackResult;

beforeAll(async () => {
	await rm(packed, { recursive: true, force: true });
	await mkdir(packed);
	// prepack builds dist/ first.
	const results = JSON.parse(
		sh(`npm pack --json --pack-destination "${packed}"`, packageRoot),
	) as PackResult[];
	const [result] = results;
	if (!result) throw new Error("npm pack reported no package.");
	pack = result;
});

describe("the packed package", () => {
	it("holds dist/, assets/ and templates/ and nothing from src/ or test/", () => {
		const files = pack.files.map((file) => file.path);
		expect(files).toContain("package.json");
		expect(files).toContain("dist/bin.js");
		expect(files).toContain("assets/bartleby.css");
		expect(files).toContain("assets/fonts/Charter-Regular.otf");
		expect(files).toContain("assets/fonts/Charter-LICENSE.txt");
		expect(files).toContain("templates/readme/README.md.njk");
		const outside = files.filter(
			(file) =>
				!/^(dist|assets|templates)\//.test(file) &&
				!["package.json", "README.md"].includes(file),
		);
		expect(outside).toEqual([]);
	});

	it("installs into an empty folder and runs", async () => {
		const app = await tempDir();
		await writeFile(path.join(app, "package.json"), '{ "private": true }\n');
		sh(
			`npm install --no-audit --no-fund "${path.join(packed, pack.filename)}"`,
			app,
		);

		expect(sh("npx --no-install bartleby --version", app).trim()).toBe(
			packageVersion(),
		);

		const dry = sh("npx --no-install bartleby add styles --prefer-not", app);
		expect(dry.trim()).toBe("Would write bartleby.css (new)");

		sh("npx --no-install bartleby add styles", app);
		const installed = path.join(
			app,
			"node_modules/@codesue/bartleby/assets/bartleby.css",
		);
		expect(await readFile(path.join(app, "bartleby.css"))).toEqual(
			await readFile(installed),
		);

		const readme = sh(
			'npx --no-install bartleby add readme --name Demo --tagline "Does a thing." --summary "It does the thing for you."',
			app,
		);
		expect(readme.trim().split("\n")).toEqual([
			"Wrote README.md",
			"Wrote .bartleby.toml (saves name, tagline and summary)",
		]);
		expect(await readFile(path.join(app, "README.md"), "utf8")).toMatch(
			/^# Demo\n/,
		);

		const icon = sh("npx --no-install bartleby add icon B --accent blue", app);
		expect(icon.trim().split("\n")).toEqual([
			"Wrote icons/favicon.svg",
			"Wrote icons/favicon.png",
			"Wrote icons/apple-touch-icon.png",
			"Updated .bartleby.toml (saves initial and accent)",
		]);
		expect(await readFile(path.join(app, "icons/favicon.svg"), "utf8")).toBe(
			await readFile(path.join(packageRoot, "icons/favicon.svg"), "utf8"),
		);
	});
});
