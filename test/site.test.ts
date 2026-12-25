import { describe, expect, it } from "vitest";
import { emptySections, parsePage } from "../src/site.js";

describe("parsePage", () => {
	it("gives sections with the same label their own ids", () => {
		const page = parsePage("# Demo\n\n## Notes\n\nOne.\n\n## Notes\n\nTwo.\n");
		expect(page?.sections.map((section) => section.id)).toEqual([
			"notes",
			"notes-2",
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

describe("a wide part", () => {
	/** The page's intro, from Markdown under its title. */
	const intro = (text: string) => parsePage(`# Demo\n\n${text}\n`)?.intro;
	const after = { html: "<p>After.</p>", wide: false };

	it.each([
		[
			"blank lines and indented lines",
			'<figure class="wide">\n  <p>One.</p>\n\n    <p>Two.</p>\n\n</figure>',
		],
		[
			"elements of its own kind",
			'<div class="wide">\n<div>\n\n</div>\n\n<div></div>\n\n</div>',
		],
		[
			"tags in a comment, a script, or an attribute",
			'<div class="wide" title="</div>">\n\n<!-- </div> -->\n\n<script>\nshow("</div>");\n\n</script>\n\n</div>',
		],
		[
			"a line that would be a heading",
			'<div class="wide">\n<p>\n\n## Not a section\n\n</p>\n</div>',
		],
	])("runs to its closing tag, past %s", (_name, html) => {
		expect(intro(`${html}\nAfter.`)).toEqual([{ html, wide: true }, after]);
	});

	it("ends at the first blank line when its first tag is never closed", () => {
		expect(intro('<figure class="wide">\n\nAfter.')).toEqual([
			{ html: '<figure class="wide">', wide: true },
			after,
		]);
	});

	it("ends at the first blank line when it's an image, which has no closing tag", () => {
		const image = '<img class="wide" src="shot.png" alt="Feeds">';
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
