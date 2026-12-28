import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { report } from "../../src/messages.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";

const flags = [
	"--name",
	"Demo",
	"--tagline",
	"Does a thing.",
	"--summary",
	"It does the thing for you.",
	"--author",
	"Suzen Fylke",
	"--author-website",
	"https://suzenfylke.com",
	"--repository",
	"https://github.com/codesue/demo",
	"--page-url",
	"https://suzenfylke.com/demo/",
	"--initial",
	"d",
	"--accent",
	"teal",
];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

describe("bartleby add site", () => {
	it("writes the page and the workflow, ignores _site/, and saves the settings", async () => {
		const dir = await tempDir();
		const result = await cli(["add", "site", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toBe(
			[
				"Wrote site/index.md",
				"Wrote .github/workflows/pages.yml",
				"Wrote .gitignore (adds _site/)",
				"Wrote bartleby.toml (saves name, tagline, summary, author, author_website, repository, page_url, initial, and accent)",
				"",
				"Next, start a git repository:",
				"  git init -b main",
				"",
				"Commit your work. Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
				"  gh repo create codesue/demo --private --source . --push",
				"  gh repo edit codesue/demo --description 'Does a thing.' --homepage https://suzenfylke.com/demo/",
				"",
				"If the repository is on GitHub already, run these instead of gh repo create:",
				"  git remote add origin https://github.com/codesue/demo.git",
				"  git push -u origin main",
				"",
				"After you commit the workflows, lock each action in them to an exact version:",
				"  gh extension install github/gh-actions-lock",
				"  gh actions-lock",
				"  git add .github/workflows",
				'  git commit -m "chore: lock the actions"',
				"",
				"To learn more about locking actions:",
				"  https://github.com/codesue/bartleby/blob/main/docs/locking-actions.md",
				"",
				"Before you publish the page, change these in the repository's Settings:",
				"  Under Pages, set Source to GitHub Actions.",
				"  Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.",
				"  In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.",
				"",
				"To change them with the gh CLI instead:",
				"  https://github.com/codesue/bartleby/blob/main/docs/github-pages.md",
				"",
				"To preview the page locally, run:",
				"  bartleby build site",
				"  bartleby preview site",
				"",
			].join("\n"),
		);
		expect(await read(dir, "site/index.md")).toMatch(
			/^# Demo\n\nIt does the thing for you\.\n/,
		);
		expect(await read(dir, ".github/workflows/pages.yml")).toMatch(
			/npx --yes @codesue\/bartleby@\^\d+\.\d+\.0 build site\n/,
		);
		expect(await read(dir, ".gitignore")).toBe("_site/\n");
		expect(parse(await read(dir, "bartleby.toml"))).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			summary: "It does the thing for you.",
			author: "Suzen Fylke",
			author_website: "https://suzenfylke.com",
			repository: "https://github.com/codesue/demo",
			page_url: "https://suzenfylke.com/demo/",
			initial: "D",
			accent: "teal",
		});
	});

	it("prints the Pages settings steps only when it writes a new workflow", async () => {
		const dir = await tempDir();
		await cli(["add", "site", ...flags], { cwd: dir });
		const again = await cli(["add", "site", ...flags], { cwd: dir });
		expect(again.code).toBe(0);
		expect(again.stdout).toContain(
			"Left .github/workflows/pages.yml as it is (no changes)\n",
		);
		expect(again.stdout).not.toContain(report.pagesNext.text);
	});

	it("warns about an accent with low contrast when it saves it, and so does build site", async () => {
		const dir = await tempDir();
		const dark = flags.map((flag) => (flag === "teal" ? "#333" : flag));
		const warning =
			'Warning: the letter\'s contrast with #333333 is 1.3:1, below 4.5:1, so it may be hard to read. For a clearer icon, pick a lighter accent in bartleby.toml, such as accent = "moss"';
		const added = await cli(["add", "site", ...dark], { cwd: dir });
		expect(added.stderr).toBe(`${warning}.\n`);
		const built = await cli(["build", "site"], { cwd: dir });
		expect(built.stderr).toContain(
			`${warning}, then run bartleby build site again.\n`,
		);
	});

	it("warns when the social preview would cut the tagline short", async () => {
		const tagline =
			"A quiet place to keep every project you make, with its releases, checks, drafts, and icons, and to remember which wonderful ones you meant to finish.";
		const args = ["add", "site", ...flags, "--tagline", tagline];
		const warning = `Warning: the tagline is ${tagline.length} characters, so social-preview.png cuts it short.`;
		const dir = await tempDir();
		const dryRun = await cli([...args, "--dry-run"], { cwd: dir });
		expect(dryRun.stderr).toBe(
			`${warning} Use one with 100 characters or fewer.\n`,
		);
		const result = await cli(args, { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			`${warning} Shorten it to 100 characters or fewer in bartleby.toml, and anywhere else you use it.\n`,
		);
	});

	it("saves the page's address with a slash at the end", async () => {
		const dir = await tempDir();
		const withoutSlash = flags.map((flag) =>
			flag === "https://suzenfylke.com/demo/"
				? "https://suzenfylke.com/demo"
				: flag,
		);
		const result = await cli(["add", "site", ...withoutSlash], { cwd: dir });
		expect(result.code).toBe(0);
		expect(parse(await read(dir, "bartleby.toml")).page_url).toBe(
			"https://suzenfylke.com/demo/",
		);
	});

	it("has Docs and Writing sections and links to GitHub in comments, so the page leaves them out", async () => {
		const dir = await tempDir();
		await cli(["add", "site", ...flags], { cwd: dir });
		const page = await read(dir, "site/index.md");
		for (const start of ["## Docs\n", "The [source code](", "## Writing\n"])
			expect(page).toContain(`<!--\n${start}`);
		expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
		const html = await read(dir, "_site/index.html");
		expect(html).not.toMatch(/<h2[^>]*>(Docs|Writing)</);
		expect(html).not.toContain("github.com/codesue/demo/issues");
	});

	it("builds the Docs and Writing sections and the links to GitHub without their comment marks", async () => {
		const dir = await tempDir();
		await cli(["add", "docs", ...flags], { cwd: dir });
		await writeFile(path.join(dir, "CHANGELOG.md"), "# Changelog\n");
		await writeFile(path.join(dir, "docs/GUIDE.md"), "# Guide\n");
		const page = await read(dir, "site/index.md");
		await writeFile(
			path.join(dir, "site/index.md"),
			page
				.replace(/^<!--\n([\s\S]*?)^-->$/gm, "$1")
				.replace("POST_URL", "https://example.com/post"),
		);
		expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
		const html = await read(dir, "_site/index.html");
		for (const heading of ["Docs", "Writing"])
			expect(html).toMatch(new RegExp(`<h2[^>]*>${heading}<`));
		expect(html).toContain(
			'<li><a href="docs/">Getting started</a><span>Install it and try it.</span></li>',
		);
		expect(html).toContain(
			'<a href="https://github.com/codesue/demo/blob/main/CHANGELOG.md">changelog</a>',
		);
		expect(html).toContain('<a href="https://github.com/codesue/demo/issues">');
	});

	it.each([
		["https://github.com/codesue/demo.git", true],
		["https://codeberg.org/me/demo", false],
	])(
		"links to the code and issues only for a repository on GitHub: %s",
		async (repository, has) => {
			const dir = await tempDir();
			const args = ["add", "site", ...flags, "--repository", repository];
			await cli(args, { cwd: dir });
			const page = await read(dir, "site/index.md");
			expect(
				page.includes("The [source code](https://github.com/codesue/demo)"),
			).toBe(has);
			expect(page.includes("(https://github.com/codesue/demo/issues)")).toBe(
				has,
			);
		},
	);

	it("leaves .gitignore alone when it already ignores _site/", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".gitignore"), "node_modules/\n/_site\n");
		const result = await cli(["add", "site", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toContain(".gitignore");
		expect(await read(dir, ".gitignore")).toBe("node_modules/\n/_site\n");
	});

	it("warns when .gitignore ignores site/, naming the line", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, ".gitignore"), "# MkDocs\n/site\n");
		const result = await cli(["add", "site", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: .gitignore ignores site/ with the line /site, so git leaves out site/index.md and the Pages workflow can't build the page. Remove that line. If another tool, such as MkDocs, builds into site/, set it to build into a different directory first.\n",
		);
		expect(await read(dir, ".gitignore")).toBe("# MkDocs\n/site\n_site/\n");
	});

	it("asks only for the settings bartleby.toml doesn't have", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "bartleby.toml"),
			'name = "Demo"\ntagline = "Does a thing."\nsummary = "It does the thing for you."\nauthor = "Suzen Fylke"\n',
		);
		const prompter = new FakePrompter({
			"--author-website": "https://suzenfylke.com",
			"--repository": "https://github.com/codesue/demo",
			"--page-url": "https://suzenfylke.com/demo/",
			"--initial": "D",
			"--accent": "plum",
		});
		const result = await cli(["add", "site"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"--author-website",
			"--repository",
			"--page-url",
			"--initial",
			"--accent",
		]);
		// The page's address comes from the repository just given.
		expect(prompter.offered["--page-url"]).toBe(
			"https://codesue.github.io/demo/",
		);
		expect([...(await snapshotTree(dir)).keys()].sort()).toEqual([
			".github/workflows/pages.yml",
			".gitignore",
			"bartleby.toml",
			"site/index.md",
		]);
	});
});
