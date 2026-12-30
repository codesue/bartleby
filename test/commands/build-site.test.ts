import {
	mkdir,
	readFile,
	rename,
	rm,
	symlink,
	writeFile,
} from "node:fs/promises";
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
	repository: "https://github.com/codesue/lantern",
	site_url: "https://suzenfylke.com/lantern/",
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

<figure class="wide-figure"><img src="shot.png" alt="Lantern's list of feeds" width="800" height="400"><figcaption>The list of feeds.</figcaption></figure>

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
	"404.html",
	".nojekyll",
	"_bartleby/bartleby.css",
	"_bartleby/fonts.css",
	"_bartleby/copy-buttons.js",
	"_bartleby/fonts/Charter-LICENSE.txt",
	"_bartleby/fonts/Charter-Regular.woff2",
	"_bartleby/fonts/HankenGrotesk-Italic-Latin.woff2",
	"_bartleby/fonts/HankenGrotesk-Italic-LatinExt.woff2",
	"_bartleby/fonts/HankenGrotesk-Latin.woff2",
	"_bartleby/fonts/HankenGrotesk-LatinExt.woff2",
	"_bartleby/fonts/HankenGrotesk-OFL.txt",
	"_bartleby/fonts/IBMPlexMono-Medium-Latin1.woff2",
	"_bartleby/fonts/IBMPlexMono-Medium-Latin2.woff2",
	"_bartleby/fonts/IBMPlexMono-Medium-Latin3.woff2",
	"_bartleby/fonts/IBMPlexMono-Medium-Pi.woff2",
	"_bartleby/fonts/IBMPlexMono-OFL.txt",
	"_bartleby/fonts/IBMPlexMono-Regular-Latin1.woff2",
	"_bartleby/fonts/IBMPlexMono-Regular-Latin2.woff2",
	"_bartleby/fonts/IBMPlexMono-Regular-Latin3.woff2",
	"_bartleby/fonts/IBMPlexMono-Regular-Pi.woff2",
	"favicon.svg",
	"favicon.png",
	"apple-touch-icon.png",
	"social-preview.png",
];

describe("bartleby build site", () => {
	it("builds the page, 404 page, styles, fonts, script, favicons, and social preview into _site/", async () => {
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

		const notFound = await read(dir, "_site/404.html");
		await expect(
			notFound.replace(packageVersion(), "VERSION"),
		).toMatchFileSnapshot("../snapshots/site/404.html");
		expect(await htmlProblems("404.html", notFound)).toEqual([]);

		// The browser downloads a preloaded font twice if fonts.css has another address for it.
		const fonts = await read(dir, "_site/_bartleby/fonts.css");
		const preloaded = /rel="preload" href="_bartleby\/([^"]+)"/.exec(html)?.[1];
		expect(fonts).toContain(`url("${preloaded}")`);
	});

	it("links the page to its address and its social preview", async () => {
		const dir = await project(
			{},
			{ ...settings, site_url: "https://lantern.example" },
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
			"Warning: the bundled Charter font doesn't have ź, 日, and 本, so social-preview.png leaves them out. [missing-characters]\n",
		);
	});

	it("warns when the social preview cuts the tagline short", async () => {
		const tagline =
			"A quiet place to keep every project you make, with its releases, checks, drafts, and icons, and to remember which wonderful ones you meant to finish.";
		const dir = await project({}, { ...settings, tagline });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			`Warning: the tagline is ${tagline.length} characters, so social-preview.png cuts it short. Shorten it to 100 characters or fewer in bartleby.toml, then run bartleby build site again. [long-tagline]\n`,
		);
	});

	it("uses a custom hex accent for fills, and ink for links", async () => {
		const dir = await project({}, { ...settings, accent: "#e0b84c" });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		for (const file of ["index.html", "404.html"]) {
			const html = await read(dir, `_site/${file}`);
			expect(html).toContain('<html lang="en">');
			expect(html).toMatch(
				/:root \{\n\s+--accent: var\(--ink\);\n\s+--accent-soft: #e0b84c;\n\s+\}/,
			);
			expect(await htmlProblems(file, html)).toEqual([]);
		}
	});

	it.each([
		["https://suzenfylke.com/lantern/", "/lantern/"],
		["https://suzenfylke.com/lantern/index.html", "/lantern/"],
		["https://lantern.example", "/"],
	])(
		"starts each link in 404.html with the path in %s",
		async (site_url, base) => {
			const dir = await project(
				{
					"docs/index.md": "# Lantern\n\n## Contents\n",
					"package.json": '{ "version": "2.3.4" }',
				},
				{ ...settings, site_url, docs_directory: "docs" },
			);
			const result = await cli(["build", "site"], { cwd: dir });
			expect(result.code).toBe(0);
			const html = await read(dir, "_site/404.html");
			expect(html).toContain('<html lang="en" data-accent="teal">');
			expect(html).toContain(
				`<a href="${base}">Lantern's home page</a>, or look for the page in <a href="${base}docs/">the docs</a>.</p>`,
			);
			const links = [...html.matchAll(/ href="([^"]*)"/g)].map(([, to]) => to);
			expect(links).toEqual([
				`${base}favicon.svg`,
				`${base}favicon.png`,
				`${base}apple-touch-icon.png`,
				`${base}_bartleby/fonts/HankenGrotesk-Latin.woff2`,
				`${base}_bartleby/fonts.css`,
				`${base}_bartleby/bartleby.css`,
				base,
				`${base}docs/`,
				base,
				"https://github.com/codesue/lantern/releases/tag/v2.3.4",
				"https://suzenfylke.com",
			]);
			expect(await htmlProblems("404.html", html)).toEqual([]);
		},
	);

	it.each(["404.html", ".nojekyll"])(
		"copies the project's own site/%s instead of writing one",
		async (file) => {
			const dir = await project({ [`site/${file}`]: "<p>Mine.</p>\n" });
			const result = await cli(["build", "site"], { cwd: dir });
			expect(result.code).toBe(0);
			expect(result.stderr).toBe("");
			expect(result.stdout.split(`Wrote _site/${file}\n`)).toHaveLength(2);
			expect(await read(dir, `_site/${file}`)).toBe("<p>Mine.</p>\n");
		},
	);

	it("shows the version from package.json before the one in bartleby.toml, linked to its release", async () => {
		const dir = await project({ "package.json": '{ "version": "2.3.4" }' });
		await cli(["build", "site"], { cwd: dir });
		const html = await read(dir, "_site/index.html");
		expect(html).toContain(
			'<span>Lantern <span aria-hidden="true">·</span> <a href="https://github.com/codesue/lantern/releases/tag/v2.3.4">2.3.4</a></span>',
		);
		expect(await htmlProblems("index.html", html)).toEqual([]);
	});

	it.each([
		["a dev version", "1.2.0-dev.0", settings.repository],
		["a candidate", "1.2.0-rc.0", settings.repository],
		["a project not on GitHub", "1.2.0", "https://example.com/lantern"],
	])("doesn't link the version of %s", async (_name, version, repository) => {
		const dir = await project({}, { ...settings, version, repository });
		await cli(["build", "site"], { cwd: dir });
		expect(await read(dir, "_site/index.html")).toContain(
			`<span>Lantern <span aria-hidden="true">·</span> ${version}</span>`,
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

	it("puts site/head.html at the end of <head>, and doesn't copy it", async () => {
		const head =
			'<link rel="stylesheet" href="demo.css">\n<script src="demo.js" defer></script>';
		const dir = await project(
			{ "site/head.html": `${head}\n`, "site/demo/head.html": "Mine." },
			{ ...settings, accent: "#e0b84c" },
		);
		await cli(["build", "site"], { cwd: dir });
		const html = await read(dir, "_site/index.html");
		expect(html).toContain(`</style>\n${head}\n</head>`);
		expect(html.indexOf(head)).toBeGreaterThan(html.indexOf("bartleby.css"));
		expect(await htmlProblems("index.html", html)).toEqual([]);
		const built = await snapshotTree(path.join(dir, "_site"));
		expect(built.has("head.html")).toBe(false);
		expect(built.has("demo/head.html")).toBe(true);
	});

	it("copies the file a link in site/ leads to, and warns about any other link", async () => {
		const dir = await project({ "assets/logo.svg": "<svg/>" });
		await symlink("../assets/logo.svg", path.join(dir, "site/logo.svg"));
		await symlink("../assets", path.join(dir, "site/assets"));
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(await read(dir, "_site/logo.svg")).toBe("<svg/>");
		expect(result.stderr).toBe(
			"Warning: the page leaves out site/assets, because it's a link that doesn't lead to a file. To include what it leads to, put a copy in site/ instead.\n",
		);
		const built = await snapshotTree(path.join(dir, "_site"));
		expect(built.has("assets/logo.svg")).toBe(false);
	});

	it("says what it would write when there's no _site/ yet, with --dry-run", async () => {
		const dir = await project();
		const result = await cli(["build", "site", "--dry-run"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toBe(
			FILES.map((file) => `Would write _site/${file} (new)\n`).join(""),
		);
	});

	it("doesn't show the changed lines of a built page with --dry-run", async () => {
		const dir = await project({ "_site/index.html": "<p>Edited.</p>\n" });
		const result = await cli(["build", "site", "--dry-run"], { cwd: dir });
		expect(result.stdout).toMatch(
			/^Would replace _site\/index\.html \(.*\)\nWould write /,
		);
		expect(result.stdout).not.toContain("Edited.");
	});

	it("counts the files that don't change in one line", async () => {
		const dir = await project();
		await cli(["build", "site"], { cwd: dir });
		const all = FILES.length;

		const dryRun = await cli(["build", "site", "--dry-run"], { cwd: dir });
		expect(dryRun.stdout).toBe(
			`Would leave ${all} files as they are (no changes)\n`,
		);
		const again = await cli(["build", "site"], { cwd: dir });
		expect(again.code).toBe(0);
		expect(again.stdout).toBe(`Left ${all} files as they are (no changes)\n`);

		await writeFile(path.join(dir, "_site/index.html"), "<p>Edited.</p>\n");
		const oneChanged = await cli(["build", "site"], { cwd: dir });
		expect(oneChanged.stdout).toMatch(
			new RegExp(
				`^Replaced _site/index\\.html \\(.*\\)\nLeft ${all - 1} files as they are \\(no changes\\)\n$`,
			),
		);
	});

	it("lists the files in _site/ that it didn't write, and leaves them there", async () => {
		const dir = await project({ "site/old.txt": "", "site/images/a.png": "" });
		await cli(["build", "site"], { cwd: dir });
		await rename(
			path.join(dir, "site/old.txt"),
			path.join(dir, "site/new.txt"),
		);
		await rm(path.join(dir, "site/images"), { recursive: true });
		const before = await snapshotTree(dir);

		const warning =
			"Warning: _site/images/a.png and _site/old.txt aren't part of this build, so they may be left from an earlier one. Bartleby never deletes a file, so delete them yourself if you don't need them.\n";
		const dryRun = await cli(["build", "site", "--dry-run"], { cwd: dir });
		expect(dryRun.code).toBe(0);
		expect(dryRun.stderr).toBe(warning);
		expect(await snapshotTree(dir)).toEqual(before);

		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(warning);
		const built = await snapshotTree(path.join(dir, "_site"));
		expect(built.has("new.txt")).toBe(true);
		expect(built.has("old.txt")).toBe(true);
		expect(built.has("images/a.png")).toBe(true);
	});

	it("lists a link in _site/ without looking inside it, and leaves out .DS_Store", async () => {
		const dir = await project({
			"mine/notes.txt": "",
			"_site/.DS_Store": "",
		});
		await symlink("../mine", path.join(dir, "_site/mine"));
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: _site/mine isn't part of this build, so it may be left from an earlier one. Bartleby never deletes a file, so delete it yourself if you don't need it.\n",
		);
	});

	it("doesn't list a file whose name differs from one it wrote only in case", async () => {
		const dir = await project({ "site/shot.png": "", "_site/Shot.png": "" });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
	});

	it("leaves out a section with nothing in it but comments, and says so", async () => {
		const dir = await project({
			"site/index.md":
				"# Lantern\n\n## Install\n\n<!-- How to install it. -->\n\n## Usage\n\nLight it.\n\n## Writing\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: site/index.md has nothing under Install or Writing, so the page leaves them out. Write something there, then run bartleby build site again.\n",
		);
		const html = await read(dir, "_site/index.html");
		expect(html).toContain('id="usage"');
		expect(html).not.toContain('id="install"');
		expect(html).not.toContain('id="writing"');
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
			"Could not find author_website in bartleby.toml: bartleby build site needs it for the project page, and never asks for settings.\nRun bartleby update in a terminal to be asked for it, or add it to bartleby.toml, then run bartleby build site again.\n",
		],
		[
			"several settings are missing",
			{},
			{ ...settings, author: "", repository: "", site_url: "", accent: "" },
			"Could not find author, repository, site_url, or accent in bartleby.toml: bartleby build site needs them for the project page, and never asks for settings.\nRun bartleby update in a terminal to be asked for them, or add them to bartleby.toml, then run bartleby build site again.\n",
		],
		[
			"there's no page",
			{ "site/index.md": null, "site/notes.txt": "" },
			settings,
			"Could not find site/index.md:",
		],
		[
			"the page has no # title",
			{ "site/index.md": "Lantern.\n\n## Install\n\n# Late title\n" },
			settings,
			"Could not find a # title in site/index.md:",
		],
		[
			"a file in site/ has the name of one it builds",
			{ "site/favicon.svg": "" },
			settings,
			"Could not copy site/favicon.svg into _site/: bartleby build site writes its own favicon.svg.",
		],
		[
			"site/ has a file for Bartleby's own directory",
			{ "site/_bartleby/extra.css": "" },
			settings,
			"Could not copy site/_bartleby/extra.css into _site/: _bartleby/ there is only for Bartleby's own files.",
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
