// The footer that build site puts on every page, and footer_links in bartleby.toml.
import { describe, expect, it } from "vitest";
import { cli } from "../helpers.js";
import { htmlProblems } from "../html.js";
import { project, read, write } from "../project.js";

const GITHUB = "https://github.com/codesue/demo";
const ALL = ["docs", "code", "changelog", "issues"];

/** Saves `links` as footer_links, if given, and builds the site. */
async function build(dir: string, links?: string[]) {
	if (links) {
		const toml = await read(dir, "bartleby.toml");
		const setting = `footer_links = ${JSON.stringify(links)}\n`;
		await write(dir, { "bartleby.toml": `${toml}${setting}` });
	}
	return cli(["build", "site"], { cwd: dir });
}

/** Each link in the page's footer, as its text and address. */
async function footer(dir: string, page: string): Promise<string[]> {
	const html = await read(dir, `_site/${page}`);
	expect(await htmlProblems(page, html)).toEqual([]);
	const [, after = ""] = html.split('<footer class="site-footer">');
	const links = after.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g);
	return [...links].map(([, href, text]) => `${text}: ${href}`);
}

const BYLINE = "Suzen Fylke: https://suzenfylke.com";

describe("the site's footer", () => {
	it("has the same links on every page, with the name and version as one link to the project page", async () => {
		const dir = await project();
		expect((await build(dir, ALL)).code).toBe(0);
		const onGitHub = [
			`Code: ${GITHUB}`,
			`Changelog: ${GITHUB}/blob/main/CHANGELOG.md`,
			`Issues: ${GITHUB}/issues`,
			BYLINE,
		];
		const version = /^version = "(.*)"$/m.exec(
			await read(dir, "bartleby.toml"),
		)?.[1];
		// You're already on the project page, so the name isn't a link there.
		expect(await footer(dir, "index.html")).toEqual([
			"Docs: docs/",
			...onGitHub,
		]);
		expect(await read(dir, "_site/index.html")).toContain(
			`<nav aria-label="Project">Demo ${version}&nbsp;<span`,
		);
		expect(await footer(dir, "docs/index.html")).toEqual([
			`Demo ${version}: ../`,
			"Docs: ../docs/",
			...onGitHub,
		]);
		expect(await footer(dir, "404.html")).toEqual([
			`Demo ${version}: /demo/`,
			"Docs: /demo/docs/",
			...onGitHub,
		]);
	});

	it("links to nothing on GitHub without footer_links, because people can't open a private repository", async () => {
		const dir = await project();
		expect((await build(dir)).code).toBe(0);
		expect(await footer(dir, "index.html")).toEqual(["Docs: docs/", BYLINE]);
	});

	it.each([
		["puts the links in the order they're listed", ["issues", "docs"]],
		["lists a repeated link once", ["issues", "docs", "issues"]],
	])("%s", async (_does, links) => {
		const dir = await project();
		await build(dir, links);
		expect(await footer(dir, "index.html")).toEqual([
			`Issues: ${GITHUB}/issues`,
			"Docs: docs/",
			BYLINE,
		]);
	});

	it("has only the name, version, and byline with an empty list", async () => {
		const dir = await project();
		await build(dir, []);
		expect(await footer(dir, "index.html")).toEqual([BYLINE]);
		expect(await read(dir, "_site/index.html")).toMatch(
			/<span>Demo [\d.]+(-dev\.0)?<\/span>/,
		);
	});

	it("leaves out a link with nowhere to go", async () => {
		const dir = await project();
		const toml = await read(dir, "bartleby.toml");
		await write(dir, {
			"bartleby.toml": toml
				.replace(/^docs_directory.*\n/m, "")
				.replace(GITHUB, "https://codeberg.org/me/demo"),
		});
		await build(dir, ALL);
		expect(await footer(dir, "index.html")).toEqual([
			"Code: https://codeberg.org/me/demo",
			BYLINE,
		]);
	});

	it("stops at a link that Bartleby doesn't know, and check finds it too", async () => {
		const dir = await project();
		const result = await build(dir, ["docs", "wiki"]);
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			'Could not use "wiki" in footer_links from bartleby.toml: the footer can link to docs, code, changelog, and issues.\nTake "wiki" out of footer_links, then run bartleby build site again.\n',
		);
		const check = await cli(["check"], { cwd: dir });
		expect(check.code).toBe(1);
		expect(check.stdout + check.stderr).toContain(
			'Could not use "wiki" in footer_links from bartleby.toml',
		);
	});
});
