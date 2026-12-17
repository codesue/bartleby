// Packs Bartleby with npm pack, installs the result into an empty folder, and
// runs it, to catch files left out of the package or packed by mistake.
// Run with: npm run test:packed
// The package file is left in .packed/ so CI can save it with the run.
import { execSync } from "node:child_process";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { packageRoot, packageVersion } from "../src/paths.js";
import { tempDir } from "./helpers.js";

const packed = path.join(packageRoot, ".packed");

function sh(command: string, cwd: string, env = process.env): string {
	return execSync(command, {
		cwd,
		env,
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

/** dist/ as the build writes it: a .js file for each .ts file in src/. */
async function builtFiles(): Promise<string[]> {
	const sources = await readdir(path.join(packageRoot, "src"), {
		recursive: true,
	});
	return sources
		.map((file) => file.split("\\").join("/"))
		.filter((file) => file.endsWith(".ts") && !file.endsWith(".d.ts"))
		.map((file) => `dist/${file.replace(/\.ts$/, ".js")}`);
}

describe("the packed package", () => {
	it("holds exactly package.json, README.md, dist/, assets/, and templates/", async () => {
		const assets = [
			"bartleby.css",
			"fonts.css",
			"fonts/Charter-Regular.otf",
			"fonts/Charter-Regular.woff2",
			"fonts/Charter-LICENSE.txt",
			"fonts/HankenGrotesk.woff2",
			"fonts/HankenGrotesk-Italic.woff2",
			"fonts/HankenGrotesk-OFL.txt",
			"fonts/IBMPlexMono-Regular.woff2",
			"fonts/IBMPlexMono-Medium.woff2",
			"fonts/IBMPlexMono-OFL.txt",
		];
		const templates = [
			"readme/README.md.njk",
			"repo/CHANGELOG.md.njk",
			"repo/RELEASING.md.njk",
			"repo/.gitignore.njk",
			"repo/.github/ISSUE_TEMPLATE/bug.md.njk",
			"repo/.github/ISSUE_TEMPLATE/idea.md.njk",
			"repo/.github/PULL_REQUEST_TEMPLATE.md.njk",
			"repo/.github/dependabot.yml.njk",
			"license/MIT.njk",
			"license/Apache-2.0.njk",
			"draft/post.md.njk",
			"draft/microblog.txt.njk",
			"draft/newsletter.md.njk",
			"release/release-notes.md.njk",
			"site/index.md.njk",
			"site/.github/workflows/pages.yml.njk",
			"site/index.html.njk",
		];
		// Anything else, such as a file left in dist/ from a removed source, fails.
		const expected = [
			"package.json",
			"README.md",
			...(await builtFiles()),
			...assets.map((file) => `assets/${file}`),
			...templates.map((file) => `templates/${file}`),
		];
		const files = pack.files.map((file) => file.path);
		expect(files.sort()).toEqual(expected.sort());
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
		expect(dry).toMatch(
			/^Would write bartleby\.css \(new\)\nWould write fonts\.css \(new\)\n/,
		);

		sh("npx --no-install bartleby add styles", app);
		const installed = path.join(
			app,
			"node_modules/@codesue/bartleby/assets/bartleby.css",
		);
		expect(await readFile(path.join(app, "bartleby.css"))).toEqual(
			await readFile(installed),
		);

		const readme = sh(
			'npx --no-install bartleby add readme --name Demo --tagline "Does a thing." --summary "It does the thing for you." --author "Suzen Fylke"',
			app,
		);
		expect(readme.trim().split("\n")).toEqual([
			"Wrote README.md",
			"Wrote .bartleby.toml (saves name, tagline, summary, and author)",
		]);
		expect(await readFile(path.join(app, "README.md"), "utf8")).toMatch(
			/^# Demo\n/,
		);

		const icon = sh(
			"npx --no-install bartleby add icon --initial B --accent blue",
			app,
		);
		expect(icon.trim().split("\n")).toEqual([
			"Wrote icons/favicon.svg",
			"Wrote icons/favicon.png",
			"Wrote icons/apple-touch-icon.png",
			"Updated .bartleby.toml (saves initial and accent)",
		]);
		expect(await readFile(path.join(app, "icons/favicon.svg"), "utf8")).toBe(
			await readFile(path.join(packageRoot, "icons/favicon.svg"), "utf8"),
		);

		// A fresh home folder, so the real global gitignore doesn't change the files.
		const home = await tempDir();
		const env: NodeJS.ProcessEnv = {
			...process.env,
			HOME: home,
			USERPROFILE: home,
			GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"),
		};
		delete env.XDG_CONFIG_HOME;
		sh(
			'npx --no-install bartleby new demo --name Demo --tagline "Does a thing." --summary "It does the thing for you." --author "Suzen Fylke" --author-website https://suzenfylke.com --initial D --accent moss --license MIT',
			app,
			env,
		);
		const demo = (await readdir(path.join(app, "demo"), { recursive: true }))
			.map((entry) => entry.split("\\").join("/"))
			.sort();
		expect(demo).toEqual(
			[
				".bartleby.toml",
				".github",
				".github/ISSUE_TEMPLATE",
				".github/ISSUE_TEMPLATE/bug.md",
				".github/ISSUE_TEMPLATE/idea.md",
				".github/PULL_REQUEST_TEMPLATE.md",
				".github/dependabot.yml",
				".github/workflows",
				".github/workflows/pages.yml",
				".gitignore",
				"CHANGELOG.md",
				"LICENSE",
				"README.md",
				"RELEASING.md",
				"site",
				"site/index.md",
			].sort(),
		);

		// The page builds from the installed package's templates, styles, and fonts.
		const built = sh(
			"npx --no-install bartleby build site",
			path.join(app, "demo"),
			env,
		);
		expect(built).toContain("Wrote _site/index.html\n");
		expect(built).toContain("Wrote _site/fonts/HankenGrotesk.woff2\n");
		expect(await readFile(path.join(app, "demo/_site/bartleby.css"))).toEqual(
			await readFile(installed),
		);
	});
});
