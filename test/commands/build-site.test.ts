import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../../src/paths.js";
import { cli, snapshotTree, tempDir } from "../helpers.js";
import { htmlProblems } from "../html.js";

const settings = {
	name: "Lantern",
	tagline: "A quiet reader for your RSS feeds.",
	summary: "Lantern shows the feeds you follow as one calm list.",
	author: "Suzen Fylke",
	author_website: "https://suzenfylke.com",
	url: "https://suzenfylke.com/lantern/",
	initial: "L",
	accent: "teal",
	version: "0.1.0-dev.0",
};

const page = `# Lantern

Lantern shows the feeds you follow as one calm list, with no counts and no badges.

<!-- Guidance like this stays out of the page. -->

## Install

It needs Node 24 or later.

\`\`\`sh
npm install -g lantern
\`\`\`

## Usage

Run \`lantern add\` with a feed's address, then \`lantern\` to read.

<figure class="wide"><img src="shot.png" alt="Lantern's list of feeds" width="800" height="400"><figcaption>The list of feeds.</figcaption></figure>

### Options

Use *--quiet* for less output.
`;

const toml = (values: Record<string, string>) =>
	Object.entries(values)
		.map(([key, value]) => `${key} = ${JSON.stringify(value)}`)
		.join("\n");

/** A project with bartleby.toml and site/index.md, plus the files given. A null file is left out. */
async function project(
	files: Record<string, string | null> = {},
	values: Record<string, string> = settings,
): Promise<string> {
	const dir = await tempDir();
	const all = {
		"bartleby.toml": toml(values),
		"site/index.md": page,
		...files,
	};
	for (const [file, contents] of Object.entries(all)) {
		if (contents === null) continue;
		await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
		await writeFile(path.join(dir, file), contents);
	}
	return dir;
}

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const FILES = [
	"index.html",
	"bartleby.css",
	"fonts.css",
	"fonts/Charter-LICENSE.txt",
	"fonts/Charter-Regular.woff2",
	"fonts/HankenGrotesk-Italic.woff2",
	"fonts/HankenGrotesk-OFL.txt",
	"fonts/HankenGrotesk.woff2",
	"fonts/IBMPlexMono-Medium.woff2",
	"fonts/IBMPlexMono-OFL.txt",
	"fonts/IBMPlexMono-Regular.woff2",
	"favicon.svg",
	"favicon.png",
	"apple-touch-icon.png",
	"social-preview.png",
];

describe("bartleby build site", () => {
	it("builds the page, styles, fonts, favicons, and social preview into _site/", async () => {
		const dir = await project();
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toBe(
			FILES.map((file) => `Wrote _site/${file}\n`).join(""),
		);

		const html = await read(dir, "_site/index.html");
		expect(html).toContain(
			`<meta name="generator" content="Bartleby ${packageVersion()}">`,
		);
		await expect(html.replace(packageVersion(), "VERSION")).toMatchFileSnapshot(
			"../snapshots/site/index.html",
		);
		expect(await htmlProblems("index.html", html)).toEqual([]);

		// Every font fonts.css names is in _site/.
		const fonts = await read(dir, "_site/fonts.css");
		const urls = [...fonts.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
		expect(urls.length).toBeGreaterThan(0);
		const built = await snapshotTree(path.join(dir, "_site"));
		for (const url of urls) expect(built.has(url ?? "")).toBe(true);
	});

	it("links the page to its address and its social preview", async () => {
		const dir = await project(
			{},
			{ ...settings, url: "https://lantern.example" },
		);
		await cli(["build", "site"], { cwd: dir });
		const html = await read(dir, "_site/index.html");
		expect(html).toContain(
			'<link rel="canonical" href="https://lantern.example/">',
		);
		expect(html).toContain(
			'<meta property="og:image" content="https://lantern.example/social-preview.png">',
		);
	});

	it("draws the social preview at 1200 by 630, the same every time", async () => {
		const dir = await project();
		await cli(["build", "site"], { cwd: dir });
		const first = await readFile(path.join(dir, "_site/social-preview.png"));
		expect([first.readUInt32BE(16), first.readUInt32BE(20)]).toEqual([
			1200, 630,
		]);
		await cli(["build", "site"], { cwd: dir });
		const second = await readFile(path.join(dir, "_site/social-preview.png"));
		expect(second.equals(first)).toBe(true);
	});

	it("leaves out characters Charter doesn't have, with a warning", async () => {
		const dir = await project(
			{},
			{ ...settings, tagline: "Feeds from Łódź and 日本." },
		);
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: Charter doesn't have ź, 日, and 本, so social-preview.png leaves them out.\n",
		);
	});

	it("uses a custom hex accent for fills, and ink for links", async () => {
		const dir = await project({}, { ...settings, accent: "#e0b84c" });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const html = await read(dir, "_site/index.html");
		expect(html).toContain('<html lang="en">');
		expect(html).toMatch(
			/:root \{\n\s+--accent: var\(--ink\);\n\s+--accent-soft: #e0b84c;\n\s+\}/,
		);
		expect(await htmlProblems("index.html", html)).toEqual([]);
	});

	it("shows the version from package.json before the one in bartleby.toml", async () => {
		const dir = await project({ "package.json": '{ "version": "2.3.4" }' });
		await cli(["build", "site"], { cwd: dir });
		expect(await read(dir, "_site/index.html")).toContain(
			'<span>Lantern <span aria-hidden="true">·</span> 2.3.4</span>',
		);
	});

	it("copies other files in site/, and replaces built files without asking", async () => {
		const dir = await project({
			"site/images/shot.png": "png",
			"_site/index.html": "<p>Edited.</p>\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toMatch(
			/^Replaced _site\/index\.html \(adds \d+ lines and removes 1 line\)\n/,
		);
		expect(result.stdout).toContain("Wrote _site/images/shot.png\n");
		expect(await read(dir, "_site/images/shot.png")).toBe("png");
	});

	it("needs only the settings the page uses", async () => {
		const { name, summary, version, ...used } = settings;
		const dir = await project({}, used);
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.stderr).toBe("");
		expect(result.code).toBe(0);
	});

	it.each([
		[
			"a setting is missing",
			{},
			{ ...settings, author_website: "" },
			"Could not build the site: bartleby.toml has no author_website: bartleby build site reads the page's settings from there, and never asks for them.",
		],
		[
			"the page's address is missing",
			{},
			{ ...settings, url: "" },
			"Could not build the site: bartleby.toml has no url: bartleby build site reads the page's settings from there, and never asks for them.",
		],
		[
			"there's no page",
			{ "site/index.md": null, "site/notes.txt": "" },
			settings,
			"Could not build the site: there's no site/index.md:",
		],
		[
			"the page has no # title",
			{ "site/index.md": "Lantern.\n\n## Install\n\n# Late title\n" },
			settings,
			"Could not build the site: site/index.md has no # title:",
		],
		[
			"a file in site/ has the name of one it builds",
			{ "site/bartleby.css": "" },
			settings,
			"Could not copy site/bartleby.css into the site: bartleby build site writes its own bartleby.css.",
		],
	])(
		"stops and writes nothing when %s",
		async (_name, files, values, message) => {
			const dir = await project(files, values);
			const result = await cli(["build", "site"], { cwd: dir });
			expect(result.code).toBe(1);
			expect(result.stderr.startsWith(message)).toBe(true);
			expect(
				[...(await snapshotTree(dir)).keys()].some((file) =>
					file.startsWith("_site/"),
				),
			).toBe(false);
		},
	);
});
