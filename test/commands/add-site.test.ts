import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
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
	"--site-url",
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
				"Wrote bartleby.toml (saves name, tagline, summary, author, author_website, repository, site_url, initial, and accent)",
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
				"If the site won't be on GitHub Pages, delete .github/workflows/pages.yml. To publish the site on another host:",
				"  https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md",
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
				"If the site will be on GitHub Pages, change these in the repository's Settings before you publish it:",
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
			site_url: "https://suzenfylke.com/demo/",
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
		expect(again.stdout).not.toContain("GitHub Pages");
	});

	/** `flags` with another address. */
	const at = (address: string) =>
		flags.map((flag) =>
			flag === "https://suzenfylke.com/demo/" ? address : flag,
		);
	const PAGES = ".github/workflows/pages.yml";

	it("prints nothing about other hosts for a github.io address", async () => {
		const dir = await tempDir();
		const args = ["add", "site", ...at("https://codesue.github.io/demo/")];
		const { stdout } = await cli(args, { cwd: dir });
		expect(stdout).toContain(
			"Before you publish the page, change these in the repository's Settings:\n  Under Pages, set Source to GitHub Actions.\n",
		);
		expect(stdout).not.toContain("host");
	});

	it("says to set a domain that has no path as the site's custom domain", async () => {
		const dir = await tempDir();
		const args = ["add", "site", ...at("https://demo.example.com")];
		const { stdout } = await cli(args, { cwd: dir });
		expect(stdout).toContain(
			"  Under Pages, set Source to GitHub Actions. Then set Custom domain to demo.example.com, before you change the domain's DNS records.\n",
		);
	});

	it("leaves out a workflow that was deleted, and says how to get it back", async () => {
		const dir = await tempDir();
		await cli(["add", "site", ...flags], { cwd: dir });
		await rm(path.join(dir, PAGES));
		const left = `Left out ${PAGES} (this project has a page without it)\n`;
		const restore =
			"bartleby add site --site-url https://codesue.github.io/demo/";

		const dryRun = await cli(["add", "site", "--dry-run"], { cwd: dir });
		expect(dryRun.stdout).toContain(
			`Would leave out ${PAGES} (this project has a page without it)\n`,
		);
		for (const args of [
			["add", "site"],
			["add", "site", "--force"],
			["add", "site", "--site-url", "https://demo.example.com"],
			["init", "--add", "site"],
		]) {
			const { stdout } = await cli(args, { cwd: dir });
			expect(stdout).toContain(left);
			expect(stdout).toContain(
				`\nTo publish the site with GitHub Pages instead, run this command. If it asks about site/index.md, pick No to keep yours:\n  ${restore}\n`,
			);
			expect(stdout).not.toContain("actions-lock");
			await expect(read(dir, PAGES)).rejects.toThrow();
		}

		const restored = await cli(restore.split(" ").slice(1), { cwd: dir });
		expect(restored.stdout).toContain(`Wrote ${PAGES}\n`);
		expect(restored.stdout).toContain("Before you publish the page");
	});

	it("writes back a workflow that was deleted for a github.io address", async () => {
		const dir = await tempDir();
		const args = ["add", "site", ...at("https://codesue.github.io/demo/")];
		await cli(args, { cwd: dir });
		await rm(path.join(dir, PAGES));
		const { stdout } = await cli(["add", "site"], { cwd: dir });
		expect(stdout).toContain(`Wrote ${PAGES}\n`);
	});

	it("writes the workflow for a page with no address saved", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "site"));
		await writeFile(path.join(dir, "site/index.md"), "# Demo\n");
		const { stdout } = await cli(["add", "site", ...flags], { cwd: dir });
		expect(stdout).toContain(`Wrote ${PAGES}\n`);
	});

	it("says what to do about GitHub Pages when the address changes", async () => {
		const dir = await tempDir();
		await cli(["add", "site", ...flags], { cwd: dir });
		const move = async (address: string) =>
			(await cli(["add", "site", "--site-url", address], { cwd: dir })).stdout;
		const setDomain =
			"If the site is still on GitHub Pages, open Pages in the repository's Settings and set Custom domain to demo.example.com. Do this before you change the domain's DNS records. To use the gh CLI instead:\n  https://github.com/codesue/bartleby/blob/main/docs/github-pages.md#optional-use-your-own-domain\n";
		const moving = `If the site is moving to another host, delete ${PAGES}. To publish the site there:\n  https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md\n`;
		const unlock =
			"Then remove the workflow from .github/workflows/actions.lock:\n  gh actions-lock\n";

		const domain = await move("https://demo.example.com");
		expect(domain).toContain(`${setDomain}\n${moving}`);
		expect(domain).not.toContain(unlock);
		// The same address, without the slash that Bartleby adds.
		expect(await move("https://demo.example.com")).not.toContain("moving");

		await writeFile(
			path.join(dir, ".github/workflows/actions.lock"),
			`workflows:\n    '${PAGES}':\n        - 'actions/checkout@v7.0.1'\n`,
		);
		const withPath = await move("https://example.com/demo/");
		expect(withPath).toContain(`${moving}\n${unlock}`);
		expect(withPath).not.toContain("Custom domain");

		const back = await move("https://codesue.github.io/demo/");
		expect(back).not.toContain("moving");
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
			`${warning}, then run bartleby build site again. [low-contrast]\n`,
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

	it("saves the site's address with a slash at the end", async () => {
		const dir = await tempDir();
		const withoutSlash = flags.map((flag) =>
			flag === "https://suzenfylke.com/demo/"
				? "https://suzenfylke.com/demo"
				: flag,
		);
		const result = await cli(["add", "site", ...withoutSlash], { cwd: dir });
		expect(result.code).toBe(0);
		expect(parse(await read(dir, "bartleby.toml")).site_url).toBe(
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
			"Warning: .gitignore ignores site/ with the line /site, so git leaves out site/index.md, and the site can't be built from the repository. Remove that line. If another tool, such as MkDocs, builds into site/, set it to build into a different directory first.\n",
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
			"--site-url": "https://suzenfylke.com/demo/",
			"--initial": "D",
			"--accent": "plum",
		});
		const result = await cli(["add", "site"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"--author-website",
			"--repository",
			"--site-url",
			"--initial",
			"--accent",
		]);
		// The site's address comes from the repository just given.
		expect(prompter.offered["--site-url"]).toBe(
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
