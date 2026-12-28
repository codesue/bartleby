import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { read, write } from "../project.js";

const settings = `name = "Lantern"
tagline = "A quiet reader for your feeds."
summary = "Lantern shows the feeds you follow as one calm list."
author = "Suzen Fylke"
author_website = "https://suzenfylke.com"
repository = "https://github.com/codesue/lantern"
page_url = "https://codesue.github.io/lantern/"
initial = "L"
accent = "blue"
`;

const page = "# Lantern\n\nMy own page.\n";

/** A project with a page of its own, and any other files. */
async function project(files: Record<string, string> = {}): Promise<string> {
	const dir = await tempDir();
	await write(dir, {
		"bartleby.toml": settings,
		"site/index.md": page,
		...files,
	});
	return dir;
}

describe("bartleby add docs", () => {
	it("writes the first page and leaves the project page alone", async () => {
		const dir = await project();
		const result = await cli(["add", "docs"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toBe(
			[
				"Wrote docs/index.md",
				"Updated bartleby.toml (saves docs_directory)",
				"",
				"Next, write the first page in docs/index.md. Describe how to install Lantern and try it, then list your other pages under Contents.",
				"",
				"To learn more about writing docs:",
				"  https://github.com/codesue/bartleby/blob/main/docs/docs-site.md",
				"",
				"To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:",
				"  ## Docs",
				"",
				"  - [Getting started](../docs/index.md): Install it and try it.",
				"",
				"To preview the page and docs locally, run:",
				"  bartleby build site",
				"  bartleby preview site",
				"",
			].join("\n"),
		);
		expect(await read(dir, "docs/index.md")).toMatch(
			/^# Get started with Lantern\n\nLantern shows the feeds you follow as one calm list\.\n/,
		);
		expect(await read(dir, "site/index.md")).toBe(page);
		expect(parse(await read(dir, "bartleby.toml")).docs_directory).toBe("docs");
	});

	it("adds the project page when there isn't one, asking what add site asks", async () => {
		const dir = await tempDir();
		const answers = {
			"--name": "Lantern",
			"--tagline": "A quiet reader for your feeds.",
			"--summary": "Lantern shows the feeds you follow as one calm list.",
			"--author": "Suzen Fylke",
			"--author-website": "https://suzenfylke.com",
			"--repository": "https://github.com/codesue/lantern",
			"--page-url": "https://codesue.github.io/lantern/",
			"--initial": "L",
			"--accent": "blue",
		};
		const prompter = new FakePrompter(answers);
		const result = await cli(["add", "docs"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(Object.keys(answers));
		expect([...(await snapshotTree(dir)).keys()].sort()).toEqual([
			".github/workflows/pages.yml",
			".gitignore",
			"bartleby.toml",
			"docs/index.md",
			"site/index.md",
		]);

		// The page and its steps are the ones that add site writes and prints.
		const other = await tempDir();
		const site = await cli(["add", "site"], {
			cwd: other,
			prompter: new FakePrompter(answers),
		});
		expect(await read(dir, "site/index.md")).toBe(
			await read(other, "site/index.md"),
		);
		const start = site.stdout.indexOf("\nNext, start a git repository:");
		const end = site.stdout.indexOf("\nTo preview the page locally");
		expect(start).toBeGreaterThan(0);
		expect(result.stdout).toContain(
			`${site.stdout.slice(start, end)}\nBefore you publish the docs, write the first page in docs/index.md. Describe how`,
		);
		expect(result.stdout).not.toContain("To preview the page locally");
		expect(result.stdout).toMatch(
			/run:\n {2}bartleby build site\n {2}bartleby preview site\n$/,
		);
	});

	it("builds as it is, with a link to it on the project page", async () => {
		const dir = await project({
			"site/index.md": "# Lantern\n\n[Read the docs](../docs/index.md)\n",
		});
		await cli(["add", "docs"], { cwd: dir });
		const result = await cli(["build", "site"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(await read(dir, "_site/index.html")).toContain('<a href="docs/">');
		const html = await read(dir, "_site/docs/index.html");
		expect(html).not.toContain("PAGE_FILE");
		expect(html).not.toContain("<!--");
	});

	it("uses the directory that's already saved, and links to it", async () => {
		const dir = await project({
			"bartleby.toml": `${settings}docs_directory = "my guides/web"\n`,
		});
		const result = await cli(["add", "docs"], { cwd: dir });
		expect(result.stdout).toContain("Wrote my guides/web/index.md\n");
		expect(result.stdout).toContain(
			"\n  - [Getting started](../my%20guides/web/index.md): Install it",
		);
	});

	it("keeps a first page you have, and turns the docs on", async () => {
		const mine = "# Mine\n";
		const dir = await project({ "docs/index.md": mine });
		const result = await cli(["add", "docs"], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("Skipped docs/index.md (exists;");
		expect(result.stdout).not.toContain("write the first page");
		expect(result.stdout).toContain("To link to the docs");
		expect(await read(dir, "docs/index.md")).toBe(mine);
		expect(parse(await read(dir, "bartleby.toml")).docs_directory).toBe("docs");
	});

	it("prints no steps when it changes nothing", async () => {
		const dir = await project();
		await cli(["add", "docs"], { cwd: dir });
		const again = await cli(["add", "docs"], { cwd: dir });
		expect(again.stdout).toBe(
			"Left docs/index.md as it is (no changes)\nLeft bartleby.toml as it is (no changes)\n",
		);
	});

	it("asks only for a name or summary that isn't saved, in a project with a page", async () => {
		const dir = await project({ "bartleby.toml": 'name = "Lantern"\n' });
		const prompter = new FakePrompter({ "--summary": "It reads feeds." });
		const result = await cli(["add", "docs"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(["--summary"]);
		expect(await read(dir, "docs/index.md")).toContain("\nIt reads feeds.\n");
	});

	it("turns away a flag that only a new page uses", async () => {
		const dir = await project();
		const before = await snapshotTree(dir);
		const result = await cli(
			["add", "docs", "--page-url", "https://example.com/"],
			{ cwd: dir },
		);
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Could not use --page-url: only a new project page uses it, and this project has site/index.md.\nLeave out --page-url. To change a saved setting, edit bartleby.toml.\n",
		);
		expect(await snapshotTree(dir)).toEqual(before);
	});
});
