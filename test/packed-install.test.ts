// Packs Bartleby with npm pack, installs the result into an empty directory,
// and runs it, to catch files left out of the package or packed by mistake.
// Run with: npm run test:packed
// The package file is left in .packed/ so CI can save it with the run.
import { execSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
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
	it("holds exactly package.json, README.md, LICENSE, dist/, assets/, and templates/", async () => {
		const assets = [
			"bartleby.css",
			"docs.css",
			"docs.js",
			"docs-search.js",
			"fonts.css",
			"copy-buttons.js",
			"fonts/Charter-Regular.otf",
			"fonts/Charter-Regular.woff2",
			"fonts/Charter-LICENSE.txt",
			"fonts/HankenGrotesk-Italic-Latin.woff2",
			"fonts/HankenGrotesk-Italic-LatinExt.woff2",
			"fonts/HankenGrotesk-Latin.woff2",
			"fonts/HankenGrotesk-LatinExt.woff2",
			"fonts/HankenGrotesk-OFL.txt",
			"fonts/IBMPlexMono-Medium-Latin1.woff2",
			"fonts/IBMPlexMono-Medium-Latin2.woff2",
			"fonts/IBMPlexMono-Medium-Latin3.woff2",
			"fonts/IBMPlexMono-Medium-Pi.woff2",
			"fonts/IBMPlexMono-OFL.txt",
			"fonts/IBMPlexMono-Regular-Latin1.woff2",
			"fonts/IBMPlexMono-Regular-Latin2.woff2",
			"fonts/IBMPlexMono-Regular-Latin3.woff2",
			"fonts/IBMPlexMono-Regular-Pi.woff2",
		];
		const templates = [
			"readme/README.md.njk",
			"repo/CHANGELOG.md.njk",
			"repo/RELEASING.md.njk",
			"repo/.gitignore.njk",
			"repo/.github/ISSUE_TEMPLATE/bug.md.njk",
			"repo/.github/ISSUE_TEMPLATE/idea.md.njk",
			"repo/.github/PULL_REQUEST_TEMPLATE.md.njk",
			"repo/.github/SECURITY.md.njk",
			"repo/.github/dependabot.yml.njk",
			"repo/.github/workflows/publish.yml.njk",
			"license/MIT.njk",
			"license/Apache-2.0.njk",
			"draft/post.md.njk",
			"draft/microblog.txt.njk",
			"draft/newsletter.md.njk",
			"release/release-notes.md.njk",
			"retire/notice.md.njk",
			"retire/notice.html.njk",
			"retire/changelog.md.njk",
			"site/index.md.njk",
			"site/.github/workflows/pages.yml.njk",
			"site/index.html.njk",
			"site/404.html.njk",
			"site/docs.html.njk",
			"site/footer.html.njk",
			"site/docs.md.njk",
			"steps/next-steps.md.njk",
		];
		// Anything else, such as a file left in dist/ from a removed source, fails.
		const expected = [
			"package.json",
			"README.md",
			"LICENSE",
			...(await builtFiles()),
			...assets.map((file) => `assets/${file}`),
			...templates.map((file) => `templates/${file}`),
		];
		const files = pack.files.map((file) => file.path);
		expect(files.sort()).toEqual(expected.sort());
	});

	it("writes every file when the reader of its output stops early, as head does", async () => {
		const cwd = await tempDir();
		const bin = path.join(packageRoot, "dist/bin.js");
		const child = spawn(process.execPath, [bin, "add", "styles"], { cwd });
		child.stdout.destroy();
		let stderr = "";
		child.stderr.on("data", (data) => {
			stderr += data;
		});
		const [code] = await once(child, "close");
		expect(stderr).toBe("");
		expect(code).toBe(0);
		const fonts = (await readdir(path.join(packageRoot, "assets/fonts")))
			.filter((file) => !file.endsWith(".otf"))
			.sort();
		expect((await readdir(path.join(cwd, "styles/fonts"))).sort()).toEqual(
			fonts,
		);
		// bartleby.toml is written last.
		expect(await readdir(cwd)).toContain("bartleby.toml");
	});

	it("installs into an empty directory and runs", async () => {
		const app = await tempDir();
		await writeFile(path.join(app, "package.json"), '{ "private": true }\n');
		sh(
			`npm install --no-audit --no-fund "${path.join(packed, pack.filename)}"`,
			app,
		);

		expect(sh("npx --no-install bartleby --version", app).trim()).toBe(
			packageVersion(),
		);

		const dry = sh("npx --no-install bartleby add styles --dry-run", app);
		expect(dry).toMatch(
			/^Would write styles\/bartleby\.css \(new\)\nWould write styles\/fonts\.css \(new\)\n/,
		);

		sh("npx --no-install bartleby add styles", app);
		const installed = path.join(
			app,
			"node_modules/@codesue/bartleby/assets/bartleby.css",
		);
		expect(await readFile(path.join(app, "styles/bartleby.css"))).toEqual(
			await readFile(installed),
		);

		const readme = sh(
			'npx --no-install bartleby add readme --name Demo --tagline "Does a thing." --summary "It does the thing for you." --author "Suzen Fylke"',
			app,
		);
		expect(readme.trim().split("\n")).toEqual([
			"Wrote README.md",
			"Updated bartleby.toml (saves name, tagline, summary, and author)",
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
			"Updated bartleby.toml (saves initial, accent, and icons_directory)",
		]);
		expect(await readFile(path.join(app, "icons/favicon.svg"), "utf8")).toBe(
			await readFile(
				path.join(packageRoot, "test/snapshots/icon/favicon.svg"),
				"utf8",
			),
		);

		sh(
			'npx --no-install bartleby new demo --name Demo --tagline "Does a thing." --summary "It does the thing for you." --author "Suzen Fylke" --author-website https://suzenfylke.com --repository https://github.com/codesue/demo --site-url https://suzenfylke.com/demo/ --initial D --accent moss --license MIT',
			app,
		);
		const demo = (await readdir(path.join(app, "demo"), { recursive: true }))
			.map((entry) => entry.split("\\").join("/"))
			.sort();
		expect(demo).toEqual(
			[
				"bartleby.toml",
				".bartleby",
				".bartleby/.gitignore",
				".bartleby/next-steps",
				".bartleby/next-steps/setup.md",
				".github",
				".github/ISSUE_TEMPLATE",
				".github/ISSUE_TEMPLATE/bug.md",
				".github/ISSUE_TEMPLATE/idea.md",
				".github/PULL_REQUEST_TEMPLATE.md",
				".github/SECURITY.md",
				".github/dependabot.yml",
				".github/workflows",
				".github/workflows/pages.yml",
				".gitignore",
				"CHANGELOG.md",
				"LICENSE",
				"README.md",
				"RELEASING.md",
				"docs",
				"docs/index.md",
				"site",
				"site/index.md",
			].sort(),
		);

		// The page builds from the installed package's templates, styles, and fonts.
		const built = sh(
			"npx --no-install bartleby build site",
			path.join(app, "demo"),
		);
		expect(built).toContain("Wrote _site/index.html\n");
		expect(built).toContain("Wrote _site/docs/index.html\n");
		expect(built).toContain(
			"Wrote _site/_bartleby/fonts/HankenGrotesk-Latin.woff2\n",
		);
		expect(
			await readFile(path.join(app, "demo/_site/_bartleby/bartleby.css")),
		).toEqual(await readFile(installed));
	});
});
