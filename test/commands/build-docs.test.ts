// The docs that bartleby build site adds to the project page.
import { readFile, rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../../src/paths.js";
import { cli, snapshotTree, tempDir } from "../helpers.js";
import { htmlProblems } from "../html.js";
import { read, write } from "../project.js";

const settings = `name = "Lantern"
tagline = "A quiet reader for your RSS feeds."
author = "Suzen Fylke"
author_website = "https://suzenfylke.com"
repository = "https://github.com/codesue/lantern"
site_url = "https://suzenfylke.com/lantern/"
initial = "L"
accent = "teal"
version = "0.1.0"
docs_directory = "docs"
`;

const contents = `# Get started with Lantern

Everything Lantern does.

## Contents

### Guides

- [Install](install.md)
- [Add a feed](guides/feeds.md)

### Reference

- [Commands](commands.md)
`;

const feeds = `# Add a feed

First, [install Lantern](../install.md#on-a-mac), or read [the contents](../index.md).

## What's a feed?

A list of posts. See [the draft](draft.md) and [the license](../../LICENSE#terms).

![A list of feeds](images/feeds.png) ![The logo](../../logo.svg)

## Options

| Option | What it does |
| --- | --- |
| \`--quiet\` | Prints less |

### Options

Go [up](#whats-a-feed) or [away](https://example.com/feeds.md).
`;

/** What the build prints about the draft, which feeds.md links to. */
const LEFT_OUT = `docs/guides/draft.md (it isn't under Contents in docs/index.md) [docs-not-listed]
  This link to it goes to the repository instead:
    docs/guides/feeds.md, line 7: draft.md
`;

/** A project with a page and docs, plus the files given. */
async function project(files: Record<string, string> = {}): Promise<string> {
	const dir = await tempDir();
	await write(dir, {
		"bartleby.toml": settings,
		"site/index.md": "# Lantern\n\n## Install\n\nLight it.\n",
		"CHANGELOG.md": "# Changelog\n",
		LICENSE: "",
		"logo.svg": "<svg/>",
		"docs/index.md": contents,
		"docs/install.md": "# Install\n\n## On a Mac\n\nLight it.\n",
		"docs/commands.md": "# Commands\n\nThere's one.\n",
		"docs/guides/feeds.md": feeds,
		"docs/guides/draft.md": "# Not ready\n",
		"docs/guides/images/feeds.png": "png",
		...files,
	});
	return dir;
}

const PAGES = [
	"index.html",
	"install/index.html",
	"guides/feeds/index.html",
	"commands/index.html",
];

describe("bartleby build site, with docs_directory", () => {
	it("builds a page for index.md and each page it lists, with what they use", async () => {
		const dir = await project();
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(`Left out ${LEFT_OUT}`);

		const docs = path.join(dir, "_site/docs");
		const built = await snapshotTree(docs);
		expect([...built.keys()].sort()).toEqual(
			[...PAGES, "guides/images/feeds.png"].sort(),
		);
		const assets = await snapshotTree(path.join(dir, "_site/_bartleby"));
		expect([...assets.keys()]).toEqual(
			expect.arrayContaining([
				"docs.css",
				"docs.js",
				"docs-search.js",
				"search.json",
			]),
		);
		for (const page of PAGES) {
			const html = await readFile(path.join(docs, page), "utf8");
			expect(await htmlProblems(page, html)).toEqual([]);
		}
		const html = await readFile(
			path.join(docs, "guides/feeds/index.html"),
			"utf8",
		);
		await expect(html.replace(packageVersion(), "VERSION")).toMatchFileSnapshot(
			"../snapshots/site/docs.html",
		);
	});

	it("writes the text under each heading for search", async () => {
		const dir = await project({
			"docs/index.md":
				"# Get started with Lantern\n\nRead `feeds` &amp; more.\n\n## Contents\n\n- [All the *options*](guides/c%23.md)\n",
			"docs/guides/c#.md": `# Options

Press <kbd>Ctrl</kbd> K,
then ![a lamp](images/feeds.png) wait.

## The \`--quiet\` flag

| Option | Default |
| --- | --- |
| One | \`<none>\` |

- A bullet

  ### In a list

\`\`\`sh
lantern --quiet
\`\`\`

## On Windows

<table><tr><td>See <b>C:\\*</b>, or &lt;path&gt;</td><td>Two</td></tr></table>

<!-- Later -->

## Empty

## On Windows

### Paths
`,
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const index = await readFile(
			path.join(dir, "_site/_bartleby/search.json"),
			"utf8",
		);
		const page = "All the options";
		const address = "../docs/guides/c%23/";
		expect(JSON.parse(index)).toEqual([
			{
				page: "Getting started",
				heading: "",
				url: "../docs/",
				text: "Read feeds & more.",
			},
			{ page, heading: "", url: address, text: "Press Ctrl K, then wait." },
			{
				page,
				heading: "The --quiet flag",
				url: `${address}#the---quiet-flag`,
				text: "Option Default One <none> A bullet In a list lantern --quiet",
			},
			{
				page,
				heading: "On Windows",
				url: `${address}#on-windows`,
				text: "See C:\\*, or <path> Two",
			},
			{
				page,
				heading: "On Windows",
				url: `${address}#on-windows-1`,
				text: "",
			},
			{ page, heading: "Paths", url: `${address}#paths`, text: "" },
		]);
	});

	it("leaves search out of docs with one page", async () => {
		const dir = await project({ "docs/index.md": "# Lantern\n\nLight it.\n" });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const assets = [
			...(await snapshotTree(path.join(dir, "_site/_bartleby"))).keys(),
		];
		expect(assets).toEqual(expect.arrayContaining(["docs.css", "docs.js"]));
		expect(assets.filter((file) => file.includes("search"))).toEqual([]);
		const html = await readFile(
			path.join(dir, "_site/docs/index.html"),
			"utf8",
		);
		expect(html).not.toContain("search");
	});

	it("uses an index or README as its directory's page", async () => {
		const dir = await project({
			"docs/index.md":
				"# Lantern\n\n## Contents\n\n- [Guides](guides/README.md)\n",
			"docs/guides/README.md":
				"# Guides\n\n[Home](../index.md), or [here](README.md#guides).\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const html = await readFile(
			path.join(dir, "_site/docs/guides/index.html"),
			"utf8",
		);
		expect(html).toContain(
			'<a href="../">Home</a>, or <a href="./#guides">here</a>',
		);
		expect(html).toContain(
			'href="https://suzenfylke.com/lantern/docs/guides/"',
		);
	});

	it("lists index.md, then the pages under Contents, in its menu", async () => {
		const dir = await project({
			"docs/index.md":
				"# Get started with Lantern\n\n## Steps\n\n- [Feeds](guides/feeds.md)\n\n## Contents\n\n- [Install](install.md)\n\n<!-- More soon. -->\n\n### Reference\n\n- [`Commands`](commands.md)\n\n## More\n\nThat's all.\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const read = (page: string) =>
			readFile(path.join(dir, "_site/docs", page), "utf8");

		const first = await read("index.html");
		const [, nav = ""] = first.split(/<\/?nav\b/);
		const links = [...nav.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)/g)];
		expect(links.map(([, href, title]) => [href, title])).toEqual([
			["./", "Getting started"],
			["install/", "Install"],
			["commands/", "Commands"],
		]);
		expect(first).toContain("<title>Get started with Lantern</title>");
		expect(first).toContain('<a class="docs-name" href="../">');
		// The menu has the contents, so the page leaves them out.
		const [, article = ""] = first.split(/<\/?article\b/);
		expect(article.match(/<h[23] id="[^"]*"/g)).toEqual([
			'<h2 id="steps"',
			'<h2 id="more"',
		]);
		expect(article).not.toContain('href="commands/"');

		const commands = await read("commands/index.html");
		expect(commands).toContain("<title>Commands · Lantern</title>");
		expect(commands).toContain('<a class="docs-name" href="../../">');
		expect(commands).toContain("<span>Previous</span> Install</a>");
		expect(await read("install/index.html")).toContain(
			"<span>Previous</span> Getting started</a>",
		);
	});

	it("gives index.md the name and place of its link under Contents", async () => {
		const dir = await project({
			"docs/index.md":
				"# Get started with Lantern\n\nLight it.\n\n## Contents\n\n### Start\n\n- [Add a feed](guides/feeds.md)\n- [Install *Lantern*](index.md)\n- [Again](index.md)\n\n### Reference\n\n- [Commands](commands.md)\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const read = (page: string) =>
			readFile(path.join(dir, "_site", page), "utf8");

		const first = await read("docs/index.html");
		const [, nav = ""] = first.split(/<\/?nav\b/);
		const menu = [...nav.matchAll(/<h2>([^<]*)|<li><a [^>]*>([^<]*)/g)];
		expect(menu.map(([, heading, title]) => heading ?? title)).toEqual([
			"Start",
			"Add a feed",
			"Install Lantern",
			"Reference",
			"Commands",
		]);
		expect(nav).toContain('<a href="./" aria-current="page">Install Lantern<');
		expect(first).toContain("<title>Get started with Lantern</title>");
		expect(first).toContain("<span>Previous</span> Add a feed</a>");
		expect(first).toContain("<span>Next</span> Commands</a>");
		expect(await read("docs/commands/index.html")).toContain(
			"<span>Previous</span> Install Lantern</a>",
		);
		expect(JSON.parse(await read("_bartleby/search.json"))).toContainEqual({
			page: "Install Lantern",
			heading: "",
			url: "../docs/",
			text: "Light it.",
		});
	});

	it("lists a page's ## headings under On this page, if it has more than one", async () => {
		const dir = await project({
			"docs/index.md":
				"# Lantern\n\n## Try `lantern` & *more*\n\nLight it.\n\n### On a Mac\n\nLight it.\n\n## Empty\n\n## Try `lantern` & *more*\n\nAgain.\n\n## Contents\n\n- [Install](install.md)\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const read = (page: string) =>
			readFile(path.join(dir, "_site/docs", page), "utf8");

		const first = await read("index.html");
		expect(await htmlProblems("index", first)).toEqual([]);
		const [, list = ""] = first.split('<h2 id="docs-here">On this page</h2>');
		const links = [
			...(list.split("</nav>")[0] ?? "").matchAll(/<a href="(.*)">(.*)<\/a>/g),
		];
		expect(links.map(([, href, text]) => [href, text])).toEqual([
			["#try-lantern--more", "Try lantern &amp; more"],
			["#try-lantern--more-1", "Try lantern &amp; more"],
		]);
		expect(await read("install/index.html")).not.toContain("On this page");
	});

	it("leaves out comments and sections with nothing else in them, and reports the sections", async () => {
		const guidance = "<!-- How to install it.\n\n- [Later](later.md)\n-->";
		const dir = await project({
			"docs/index.md": `# Lantern\n\n${guidance}\n\n## Install\n\n${guidance}\n\n## Try *it*\n\n## Usage\n\n### From a script\n\n## Contents\n\n${guidance}\n\n- [Install](install.md)\n\n## More\n`,
			"docs/install.md":
				"# Install\n\n## On a Mac\n\n<!-- Soon. -->\n\n```html\n<!-- Kept -->\n```\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: docs/index.md has nothing under Install, Try *it*, or More, so the page leaves them out. Write something there, then run bartleby build site again.\nLeft out docs/commands.md (it isn't under Contents in docs/index.md) [docs-not-listed]\nLeft out docs/guides/draft.md (it isn't under Contents in docs/index.md) [docs-not-listed]\nLeft out docs/guides/feeds.md (it isn't under Contents in docs/index.md) [docs-not-listed]\n",
		);
		const read = (page: string) =>
			readFile(path.join(dir, "_site/docs", page), "utf8");

		const first = await read("index.html");
		expect(first).not.toContain("<!--");
		expect(first.match(/<h[1-6] [^>]*>/g)).toEqual([
			'<h1 id="lantern">',
			'<h2 id="usage">',
			'<h3 id="from-a-script">',
		]);

		const install = await read("install/index.html");
		expect(install).toContain('<h2 id="on-a-mac">');
		expect(install).not.toContain("Soon.");
		expect(install).toContain("&lt;!-- Kept --&gt;");
	});

	it("points the links on the project page at the site too", async () => {
		const page = `# Lantern

[The docs](../docs/index.md), [a page](../docs/guides/feeds.md#options), and [a draft](../docs/guides/draft.md).

[A demo](demo/), [its script](demo/run.js), [another page](more.html), and [the license](../LICENSE).

[Away](https://example.com/a.md), [the top](/), [a section](#install), and [this page](index.md#install).

![Feeds](../docs/guides/images/feeds.png) ![A lamp](images/a%20lamp.png) ![The logo](../logo.svg)

<a href="kept.md">HTML</a>

## Install

Light it.
`;
		const dir = await project({
			"site/index.md": page,
			"site/demo/index.html": "",
			"site/demo/run.js": "",
			"site/more.html": "",
			"site/images/a lamp.png": "png",
			"docs/commands.md":
				"# Commands\n\n[Home](../site/index.md#install), [the demo](../site/demo/index.html), and ![a lamp](<../site/images/a lamp.png>)\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		const addresses = async (page: string, start: RegExp) => {
			const html = await readFile(path.join(dir, "_site", page), "utf8");
			const [, main = ""] = html.split(start);
			return [...main.matchAll(/ (?:href|src)="([^"]*)"/g)].map(
				([, address]) => address,
			);
		};
		const github = "https://github.com/codesue/lantern";
		expect(
			(await addresses("index.html", /<\/h1>|<\/main>/)).slice(0, 15),
		).toEqual([
			"docs/",
			"docs/guides/feeds/#options",
			`${github}/blob/main/docs/guides/draft.md`,
			"demo/",
			"demo/run.js",
			"more.html",
			`${github}/blob/main/LICENSE`,
			"https://example.com/a.md",
			"/",
			"#install",
			"./#install",
			"docs/guides/images/feeds.png",
			"images/a%20lamp.png",
			`${github}/raw/main/logo.svg`,
			"kept.md",
		]);
		expect(
			await addresses("docs/commands/index.html", /<\/?article\b/),
		).toEqual([
			"../../#install",
			"../../demo/index.html",
			"../../images/a%20lamp.png",
		]);
	});

	it("links to files with spaces and symbols in their names", async () => {
		const dir = await project({
			"docs/index.md":
				"# Lantern\n\n[The draft](d%23.md)\n\n## Contents\n\n- [C# and F#](c%23%20notes.md)\n",
			"docs/c# notes.md": "# C#\n\nLight it.\n",
			"docs/d#.md": "# Draft\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("Wrote _site/docs/c# notes/index.html\n");
		const html = await readFile(
			path.join(dir, "_site/docs/index.html"),
			"utf8",
		);
		expect(html).toContain('<li><a href="c%23%20notes/">C# and F#</a></li>');
		expect(html).toContain("/blob/main/docs/d%23.md");
	});

	it("keeps a page valid with HTML tables, and headings named like its own parts", async () => {
		const table = "<tbody>\n<tr><td>One</td></tr>\n</tbody>\n</table>";
		const dir = await project({
			"docs/install.md": `# Install\n\n<table class="big">\n${table}\n\n<table>\n${table}\n\n## Contents\n\n## Text\n\nLight it.\n`,
		});
		await cli(["build", "site"], { cwd: dir });
		const html = await readFile(
			path.join(dir, "_site/docs/install/index.html"),
			"utf8",
		);
		expect(await htmlProblems("install", html)).toEqual([]);
	});

	it.each([
		["text after a link", "- [Install](install.md), or two"],
		["text with no link", "- Install"],
		["a link to a file that isn't a page", "- [Changes](../CHANGELOG.md)"],
		["a link to another site", "- [Away](https://example.com/a.md)"],
		["a paragraph", "[Install](install.md)"],
		["a numbered list", "1. [Install](install.md)"],
		["a smaller heading", "#### Install"],
	])("stops at %s under Contents, and names the line", async (_name, line) => {
		const dir = await project({
			"docs/index.md": `# Lantern\n\n## Contents\n\n### Guides\n\n- [Commands](commands.md)\n\n### More\n\n${line}\n`,
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toBe(
			"Could not read the contents in docs/index.md: line 11 has something other than a link to a page.\nUnder Contents, use only ### headings and lists of links to your pages, such as - [Install](install.md). Put anything else in another section, then run bartleby build site again.\n",
		);
	});

	it("stops at a list inside a list under Contents", async () => {
		const dir = await project({
			"docs/index.md":
				"# Lantern\n\n## Contents\n\n- [Install](install.md)\n  - [Commands](commands.md)\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain("line 6 has something other than a link");
	});

	it("copies an image once when two pages use it", async () => {
		const image = "![Feeds](guides/images/feeds.png)";
		const dir = await project({
			"docs/install.md": `# Install\n\n${image}\n\n${image}\n`,
			"docs/commands.md": `# Commands\n\n${image}\n`,
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout.match(/feeds\.png/g)).toHaveLength(1);
	});

	it("lists the pages it would leave out, in a dry run", async () => {
		const dir = await project();
		const result = await cli(["build", "site", "--dry-run"], { cwd: dir });
		expect(result.stderr).toBe(`Would leave out ${LEFT_OUT}`);
	});

	it("lists every broken link before it stops, and writes nothing", async () => {
		const dir = await project({
			"site/index.md":
				"# Lantern\n\n[The docs](docs/) and [the draft](../docs/guides/draft.md#soon).\n",
			"docs/index.md":
				"# Lantern\n\n## Contents\n\n- [Feeds](guides/feeds.md)\n- [Setup](setup.md)\n- [Commands](commands.md)\n",
			"docs/commands.md":
				"# Commands\n\n[![A lamp](lamp.png)](lamp.png) and [flags](flags.md#all)\n",
		});
		const before = await snapshotTree(dir);
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stdout).toBe("");
		expect(result.stderr).toBe(
			`Would leave out docs/guides/draft.md (it isn't under Contents in docs/index.md) [docs-not-listed]
  These links to it go to the repository instead:
    site/index.md, line 3: ../docs/guides/draft.md#soon
    docs/guides/feeds.md, line 7: draft.md
Would leave out docs/install.md (it isn't under Contents in docs/index.md) [docs-not-listed]
  This link to it goes to the repository instead:
    docs/guides/feeds.md, line 3: ../install.md#on-a-mac
Could not build the site: 4 links go to files that don't exist.
  site/index.md, line 3: docs/
  docs/index.md, line 6: setup.md
  docs/commands.md, line 3: lamp.png
  docs/commands.md, line 3: flags.md#all
Fix each link or add its file, then run bartleby build site again.
`,
		);
		expect(await snapshotTree(dir)).toEqual(before);
	});

	it("lists a link whose capital letters don't match the file's, which wouldn't work on GitHub", async () => {
		const dir = await project({
			"site/index.md": "# Lantern\n\n[Setup](../docs/Setup.md)\n",
			"docs/index.md": "# Lantern\n\n## Contents\n\n- [Setup](setup.md)\n",
			"docs/setup.md": "# Setup\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"line 3 links to ../docs/Setup.md, and there's no such file",
		);
	});

	it("leaves out front matter, and still names the right line", async () => {
		const page = "---\ntitle: Setup\nsidebar_position: 2\n---\n\n# Set up\n";
		const dir = await project({
			"docs/index.md": "# Lantern\n\n## Contents\n\n- [Setup](setup.md)\n",
			"docs/setup.md": page,
		});
		await cli(["build", "site"], { cwd: dir });
		const html = await read(dir, "_site/docs/setup/index.html");
		expect(html).not.toContain("sidebar_position");
		await write(dir, { "docs/setup.md": `${page}\n[Gone](gone.md)\n` });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.stderr).toContain("line 8 links to gone.md");
	});

	it("names the line a link is on, wherever it is", async () => {
		const dir = await project({
			"docs/index.md":
				"# Lantern\n\n## Contents\n\n- [Commands](commands.md)\n",
			"docs/commands.md": `# Commands

Some \`code
on two lines\`, <b
class="b">HTML</b>, and [a
link](a.md), then ![an image](b.png)

| Command | Page |
| --- | --- |
| One | [c](c.md) |
| Two | [d](d.md) |

- A list
  - [e](e.md)

    > And [f][later]

<figure class="wide-figure">

[Not a link](g.md)

</figure>

[later]: f.md
[h](h.md)
`,
		});
		const result = await cli(["build", "site"], { cwd: dir });
		const lines = result.stderr.matchAll(/^ {2}docs\/commands\.md, (.*)$/gm);
		expect([...lines].map(([, line]) => line)).toEqual([
			"line 5: a.md",
			"line 6: b.png",
			"line 10: c.md",
			"line 11: d.md",
			"line 14: e.md",
			"line 16: f.md",
			"line 25: h.md",
		]);
	});

	it("prints nothing about links that are meant to go to the repository", async () => {
		const dir = await project({
			"docs/guides/feeds.md":
				"# Feeds\n\n[Changes](../../CHANGELOG.md), [the license](../../LICENSE), [pictures](images/), and [one](images/feeds.png).\n",
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Left out docs/guides/draft.md (it isn't under Contents in docs/index.md) [docs-not-listed]\n",
		);
	});

	it("builds no docs without the setting", async () => {
		const dir = await project({
			"bartleby.toml": settings.replace(/^docs_directory.*\n/m, ""),
		});
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toContain("docs");
	});

	it.each([
		[
			"there's no index.md",
			{
				"bartleby.toml": settings.replace(
					/^docs_directory.*/m,
					'docs_directory = "guides"',
				),
			},
			"Could not find guides/index.md: docs_directory in bartleby.toml makes it the first page of the docs.\nAdd guides/index.md, or delete docs_directory, then run bartleby build site again.\n",
		],
		[
			"a page has no title",
			{ "docs/install.md": "Light it.\n" },
			"Could not find a # title in docs/install.md: its page in the docs takes its title from it.\nStart docs/install.md with a line such as # Install, then run bartleby build site again.\n",
		],
		[
			"a link goes to a file that isn't there",
			{ "docs/commands.md": "# Commands\n\nSee [flags](flags.md#all).\n" },
			"Could not build the page from docs/commands.md: line 3 links to flags.md#all, and there's no such file.\nFix the link or add the file, then run bartleby build site again.\n",
		],
		[
			"a link isn't valid",
			{ "docs/commands.md": "# Commands\n\nSee [flags](%ff.md).\n" },
			"Could not build the page from docs/commands.md: line 3 links to %ff.md, and there's no such file.\nFix the link or add the file, then run bartleby build site again.\n",
		],
		[
			"two pages have the same address",
			{
				"docs/index.md":
					"# Lantern\n\n## Contents\n\n- [Guides](guides.md)\n- [More](guides/README.md)\n",
				"docs/guides.md": "# Guides\n",
				"docs/guides/README.md": "# More\n",
			},
			"Could not build docs/guides/README.md: docs/guides.md has the same address on the site, docs/guides/.\nRename one of them, or take it off the list in docs/index.md, then run bartleby build site again.\n",
		],
	])("stops when %s, and writes nothing", async (_name, files, message) => {
		const dir = await project({
			"docs/guides/feeds.md": "# Feeds\n",
			...files,
		});
		await rm(path.join(dir, "docs/guides/draft.md"));
		const before = await snapshotTree(dir);
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toBe(message);
		expect(await snapshotTree(dir)).toEqual(before);
	});
});
