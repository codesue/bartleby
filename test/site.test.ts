import { describe, expect, it } from "vitest";
import { emptySections, needsIntro, parsePage } from "../src/site.js";

describe("parsePage", () => {
	it("gives sections with the same label their own ids", () => {
		const page = parsePage("# Demo\n\n## Notes\n\nOne.\n\n## Notes\n\nTwo.\n");
		expect(page?.sections.map((section) => section.id)).toEqual([
			"notes",
			"notes-1",
		]);
	});

	it.each([
		["What's new in 0.7?", "whats-new-in-07"],
		["Install & run", "install--run"],
		["Crème brûlée", "crème-brûlée"],
		["`snake_case` names", "snake_case-names"],
		["!!!", "section"],
	])("gives the section %j the id %j", (heading, id) => {
		const page = parsePage(`# Demo\n\n## ${heading}\n\nText.\n`);
		expect(page?.sections.map((section) => section.id)).toEqual([id]);
	});

	it("gives a ### heading an id, and counts every heading with the same text", () => {
		const page = parsePage(
			"# Demo\n\n## Usage\n\n### Options\n\nOne.\n\n## Options\n\nTwo.\n",
		);
		expect(page?.sections).toEqual([
			{
				id: "usage",
				label: "Usage",
				parts: [
					{
						html: '<h3 id="options">Options</h3>\n<p>One.</p>',
						wide: false,
					},
				],
			},
			{
				id: "options-1",
				label: "Options",
				parts: [{ html: "<p>Two.</p>", wide: false }],
			},
		]);
	});

	it.each([
		["# `demo` by [Ada](https://ada.example) \\*new\\*", "demo by Ada *new*"],
		["# ![Demo](logo.svg)", "Demo"],
	])("reads the title of %j as %j", (heading, title) => {
		expect(parsePage(`${heading}\n`)?.title).toBe(title);
	});

	it("keeps HTML between two comments, and leaves out comments on their own", () => {
		const kept = "<!-- a --><b>Demo</b><!-- b -->";
		const page = parsePage(`# Demo\n\n${kept}\n\n<!-- c --><!-- d -->\n`);
		expect(page?.intro).toEqual([{ html: kept, wide: false }]);
	});

	it("lets the keyboard reach code blocks from Markdown, and leaves a <pre> in HTML alone", () => {
		const page = parsePage(
			"# Demo\n\n```sh\nrun\n```\n\n    indented\n\n<pre>mine</pre>\n",
		);
		expect(page?.intro).toEqual([
			{
				html: '<pre tabindex="0"><code class="language-sh">run\n</code></pre>\n<pre tabindex="0"><code>indented\n</code></pre>\n<pre>mine</pre>',
				wide: false,
			},
		]);
	});

	it("puts a table from Markdown in a box that scrolls, and leaves a <table> in HTML alone", () => {
		const table = "<table><tr><td>Mine</td></tr></table>";
		const page = parsePage(`# Demo\n\n| Size |\n| --- |\n\n${table}\n`);
		expect(page?.intro).toEqual([
			{
				html: `<div class="table-scroll" role="group" aria-label="Table" tabindex="0">\n<table>\n<thead>\n<tr>\n<th>Size</th>\n</tr>\n</thead>\n</table>\n</div>\n${table}`,
				wide: false,
			},
		]);
	});

	it.each(["https://example.com/a_b_c", "http://localhost:8000"])(
		"turns %s into a link",
		(url) => {
			const page = parsePage(`# Demo\n\nSee ${url}.\n`);
			expect(page?.intro).toEqual([
				{ html: `<p>See <a href="${url}">${url}</a>.</p>`, wide: false },
			]);
		},
	);

	it.each([
		"readme.md",
		"example.com",
		"ada@example.com",
		"mailto:ada@example.com",
		"ftp://example.com",
		"//example.com",
	])("leaves %s as text", (text) => {
		const page = parsePage(`# Demo\n\nSee ${text}\n`);
		expect(page?.intro).toEqual([{ html: `<p>See ${text}</p>`, wide: false }]);
	});

	it("leaves an address in code as text", () => {
		const page = parsePage("# Demo\n\n`https://example.com`\n");
		expect(page?.intro).toEqual([
			{ html: "<p><code>https://example.com</code></p>", wide: false },
		]);
	});

	it("leaves out a section inside a comment", () => {
		const page = parsePage(
			"# Demo\n\n## Usage\n\nRun it.\n\n<!--\n## Writing\n\nPosts.\n\n<ul>\n<li>One</li>\n</ul>\n-->\n",
		);
		expect(page?.sections).toEqual([
			{
				id: "usage",
				label: "Usage",
				parts: [{ html: "<p>Run it.</p>", wide: false }],
			},
		]);
	});
});

describe("a list of links", () => {
	/** The HTML of a section with this heading and text. */
	const section = (heading: string, text: string) =>
		parsePage(`# Demo\n\n## ${heading}\n\n${text}\n`)?.sections[0]?.parts;
	const list = "- [Feeds](feeds.md): Add a *feed*.\n- [Settings](settings.md)";
	const styled =
		'<ul class="link-list">\n<li><a href="feeds.md">Feeds</a><span>Add a <em>feed</em>.</span></li>\n<li><a href="settings.md">Settings</a></li>\n</ul>';

	it.each([
		["as it is", list, styled],
		["with a blank line between items", list.replace("\n", "\n\n"), styled],
		[
			"with text around it",
			`Before.\n\n${list}\n\nAfter.`,
			`<p>Before.</p>\n${styled}\n<p>After.</p>`,
		],
	])(
		"gets the layout for guides in the Docs section, %s",
		(_name, text, html) => {
			expect(section("Docs", text)).toEqual([{ html, wide: false }]);
		},
	);

	it("gets the layout for posts in the Writing section", () => {
		const posts = "- [One](https://a.example)\n- [Two](https://b.example)";
		const html =
			'<ul class="link-list">\n<li><a href="https://a.example">One</a></li>\n<li><a href="https://b.example">Two</a></li>\n</ul>';
		expect(section("Writing", posts)).toEqual([{ html, wide: false }]);
	});

	it.each([
		["in another section", "Usage", list],
		["in a section named like a property of every object", "Constructor", list],
		["with a description of a post", "Writing", "- [One](one.md): The first."],
		["with an item that isn't a link", "Docs", `${list}\n- More soon`],
		[
			"with text after a link and no colon",
			"Docs",
			"- [Feeds](feeds.md) and more",
		],
		[
			"with a list in it",
			"Docs",
			"- [Feeds](feeds.md): Add one.\n  - Remove one.",
		],
	])("stays an ordinary list %s", (_name, heading, text) => {
		const [part] = section(heading, text) ?? [];
		expect(part?.html).toMatch(/^<ul>\n/);
		expect(part?.html).not.toContain("<span>");
	});
});

describe("a wide part", () => {
	/** The page's intro, from Markdown under its title. */
	const intro = (text: string) => parsePage(`# Demo\n\n${text}\n`)?.intro;
	const after = { html: "<p>After.</p>", wide: false };

	it.each([
		[
			"blank lines and indented lines",
			'<figure class="wide-figure">\n  <p>One.</p>\n\n    <p>Two.</p>\n\n</figure>',
		],
		[
			"elements of its own kind",
			'<div class="wide-figure">\n<div>\n\n</div>\n\n<div></div>\n\n</div>',
		],
		[
			"tags in a comment, a script, or an attribute",
			'<div class="wide-figure" title="</div>">\n\n<!-- </div> -->\n\n<script>\nshow("</div>");\n\n</script>\n\n</div>',
		],
		[
			"a line that would be a heading",
			'<div class="wide-figure">\n<p>\n\n## Not a section\n\n</p>\n</div>',
		],
	])("runs to its closing tag, past %s", (_name, html) => {
		expect(intro(`${html}\nAfter.`)).toEqual([{ html, wide: true }, after]);
	});

	it("can have other classes too", () => {
		const html = '<div class="demo wide-figure dark">\n\n</div>';
		expect(intro(html)).toEqual([{ html, wide: true }]);
	});

	it("isn't an element whose class only contains the name", () => {
		const html = '<div class="wide-figure-note">One.</div>';
		expect(intro(html)).toEqual([{ html, wide: false }]);
	});

	it("ends at the first blank line when its first tag is never closed", () => {
		expect(intro('<figure class="wide-figure">\n\nAfter.')).toEqual([
			{ html: '<figure class="wide-figure">', wide: true },
			after,
		]);
	});

	it("ends at the first blank line when it's an image, which has no closing tag", () => {
		const image = '<img class="wide-figure" src="shot.png" alt="Feeds">';
		expect(intro(`${image}\n\nAfter.`)).toEqual([
			{ html: image, wide: true },
			after,
		]);
	});
});

describe("emptySections", () => {
	it.each([
		["nothing", "", ["Usage"]],
		["only comments", "<!-- One. -->\n\n<!--\nTwo.\n-->", ["Usage"]],
		["text", "Run it.", []],
		["a smaller heading", "### Options", []],
		["a code block", "```sh\n## not a heading\n```", []],
	])("under a section with %s", (_name, text, empty) => {
		const source = `# Demo\n\n## Install\n\nGet it.\n\n## Usage\n\n${text}\n`;
		expect(emptySections(source)).toEqual(empty);
		expect(emptySections(source.replaceAll("\n", "\r\n"))).toEqual(empty);
	});
});

describe("needsIntro", () => {
	const guide = "<!-- Describe it. -->";

	it.each([
		["only a comment", guide, true],
		["the tagline, then a comment", `Does a thing.\n\n${guide}`, true],
		["a comment, then text", `${guide}\n\nIt does a thing for you.`, false],
		["the tagline, then text", "Does a thing.\n\nIt helps you.", false],
		["only the tagline", "Does a thing.", false],
		["nothing", "", false],
		["a comment in a code block", `\`\`\`html\n${guide}\n\`\`\``, false],
	])("with %s under the title", (_name, text, needs) => {
		const source = `# Demo\n\n${text}\n\n## Install\n\nGet it.\n`;
		expect(needsIntro(source, "Does a thing.")).toBe(needs);
		const crlf = source.replaceAll("\n", "\r\n");
		expect(needsIntro(crlf, "Does a thing.")).toBe(needs);
	});

	it("needs a title, and looks only as far as the first section", () => {
		expect(needsIntro(guide)).toBe(false);
		expect(needsIntro(`# Demo\n\n${guide}\n`)).toBe(true);
		expect(needsIntro(`# Demo\n\n## Install\n\n${guide}\n`)).toBe(false);
	});
});
