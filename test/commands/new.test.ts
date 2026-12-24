import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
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
	"moss",
];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const FILES = [
	"README.md",
	"CHANGELOG.md",
	"RELEASING.md",
	"site/index.md",
	".github/workflows/pages.yml",
	".github/ISSUE_TEMPLATE/bug.md",
	".github/ISSUE_TEMPLATE/idea.md",
	".github/PULL_REQUEST_TEMPLATE.md",
	".github/dependabot.yml",
];

describe("bartleby new", () => {
	it("makes a folder with every file, .gitignore, and bartleby.toml", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "demo", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout).toBe(
			[
				...FILES.map((file) => `Wrote demo/${file}`),
				"Wrote demo/.gitignore",
				"Wrote demo/bartleby.toml (saves name, tagline, summary, author, author_website, repository, page_url, initial, accent, registries, and version)",
				"Next, start a git repository:",
				"  cd demo",
				"  git init -b main",
				"Next, before the page is first published, change two settings in the repo's Settings:",
				"  Under Pages, set Source to GitHub Actions.",
				"  Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page, and a branch rule for release/*, so you can republish it from a release branch.",
				"  To change them with the gh CLI instead: https://github.com/codesue/bartleby/blob/main/docs/github-pages.md",
				"To preview the page, run bartleby build site and open _site/index.html.",
				"",
			].join("\n"),
		);

		const demo = path.join(dir, "demo");
		expect([...(await snapshotTree(demo)).keys()].sort()).toEqual(
			[...FILES, ".gitignore", "bartleby.toml"].sort(),
		);
		expect(parse(await read(demo, "bartleby.toml"))).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			summary: "It does the thing for you.",
			author: "Suzen Fylke",
			author_website: "https://suzenfylke.com",
			repository: "https://github.com/codesue/demo",
			page_url: "https://suzenfylke.com/demo/",
			initial: "D",
			accent: "moss",
			registries: [],
			version: "0.1.0-dev.0",
		});
		expect(await read(demo, ".gitignore")).toMatch(/^_site\/$/m);
		expect(await read(demo, "README.md")).toContain("## Copyright");
		expect(await read(demo, "CHANGELOG.md")).toContain(
			"All notable changes to Demo",
		);
		expect(await read(demo, ".github/PULL_REQUEST_TEMPLATE.md")).toContain(
			"not accepting pull requests",
		);
	});

	it("with registries, writes the publish workflow and says how to set it up", async () => {
		const dir = await tempDir();
		const result = await cli(
			["new", "demo", ...flags, "--registries", "npm,pypi"],
			{ cwd: dir },
		);
		expect(result.stdout).toContain(
			"Wrote demo/.github/workflows/publish.yml\n",
		);
		expect(result.stdout.endsWith(`${report.publishNext}\n`)).toBe(true);
		const workflow = await read(
			path.join(dir, "demo"),
			".github/workflows/publish.yml",
		);
		expect(workflow).toContain("npm stage publish");
		expect(workflow).toContain("pypa/gh-action-pypi-publish");
	});

	it("writes the same files as the add commands", async () => {
		const made = await tempDir();
		await cli(["new", "demo", ...flags, "--registries", "npm"], { cwd: made });

		const added = await tempDir();
		const add = (args: string[]) => cli(["add", ...args], { cwd: added });
		await add(["readme", ...flags.slice(0, 8)]);
		// add github saves the registries, which add changelog then reads.
		await add(["github", "--registries", "npm"]);
		await add(["changelog"]);
		await add(["site", ...flags]);

		const fromNew = await snapshotTree(path.join(made, "demo"));
		const fromAdd = await snapshotTree(added);
		for (const file of FILES) expect(fromNew.get(file)).toBe(fromAdd.get(file));
	});

	it.each([
		[
			"MIT",
			"MIT License",
			/^MIT License\n\nCopyright \(c\) 2026 Suzen Fylke\n/,
		],
		["apache-2.0", "Apache License 2.0", /^\s+Apache License\n/],
	])(
		"adds LICENSE and a License section with --license %s",
		async (id, title, text) => {
			const dir = await tempDir();
			const result = await cli(["new", "demo", ...flags, "--license", id], {
				cwd: dir,
			});
			expect(result.code).toBe(0);
			const demo = path.join(dir, "demo");
			expect(await read(demo, "LICENSE")).toMatch(text);
			const readme = await read(demo, "README.md");
			expect(readme).toContain(
				`## License\n\nDemo is released under the [${title}](LICENSE).\n`,
			);
			expect(readme).not.toContain("## Copyright");
			expect(readme).toContain("pull requests are welcome");
			expect(
				await read(demo, ".github/PULL_REQUEST_TEMPLATE.md"),
			).not.toContain("not accepting");
			expect(parse(await read(demo, "bartleby.toml")).license).toBe(
				title === "MIT License" ? "MIT" : "Apache-2.0",
			);
		},
	);

	it("rejects a license it has no text for, before asking anything", async () => {
		const dir = await tempDir();
		const prompter = new FakePrompter();
		const result = await cli(["new", "--license", "GPL-3.0"], {
			cwd: dir,
			prompter,
		});
		expect(result.code).toBe(2);
		expect(prompter.asked).toEqual([]);
		expect(result.stderr).toBe(
			'Could not use "GPL-3.0" as the license: Bartleby has the text of MIT and Apache-2.0 only.\nPass --license MIT or --license Apache-2.0, or leave it out for no license.\n',
		);
	});

	it("refuses a folder with files in it, and suggests bartleby init", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "demo"));
		await writeFile(path.join(dir, "demo", "notes.txt"), "mine\n");
		const result = await cli(["new", "demo", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not make a new project in demo: that folder already has files in it\.\n.*bartleby init in demo/,
		);
		expect([...(await snapshotTree(path.join(dir, "demo"))).keys()]).toEqual([
			"notes.txt",
		]);
	});

	it("refuses a path that is a file", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "demo"), "mine\n");
		const result = await cli(["new", "demo", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(/a file with that name is already there/);
	});

	it("writes into an empty folder, and the current one without cd", async () => {
		const dir = await tempDir();
		const result = await cli(["new", ".", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("Wrote README.md\n");
		expect(result.stdout).toMatch(
			/Next, start a git repository:\n {2}git init -b main\nNext, before the page/,
		);
	});

	it("writes into a clone of an empty repository, and leaves out git init", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, ".git"));
		await writeFile(path.join(dir, ".DS_Store"), "");
		const result = await cli(["new", ".", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toContain("git init");
	});

	it("quotes the folder in the cd step so a shell reads it literally", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "cost$HOME", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("\n  cd 'cost$HOME'\n");
	});

	it("asks for everything in a terminal", async () => {
		const dir = await tempDir();
		const prompter = new FakePrompter({
			path: "demo",
			"--name": "Demo",
			"--tagline": "Does a thing.",
			"--summary": "It does the thing for you.",
			"--author": "Suzen Fylke",
			"--author-website": "https://suzenfylke.com",
			"--author-blog": "",
			"--repository": "https://github.com/codesue/demo",
			"--page-url": "https://suzenfylke.com/demo/",
			"--initial": "D",
			"--accent": "teal",
			"--registries": "npm",
		});
		const result = await cli(["new"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"path",
			"--name",
			"--tagline",
			"--summary",
			"--author",
			"--author-website",
			"--author-blog",
			"--repository",
			"--page-url",
			"--initial",
			"--accent",
			"--registries",
		]);
		const settings = parse(await read(path.join(dir, "demo"), "bartleby.toml"));
		expect(settings).toMatchObject({ accent: "teal", registries: ["npm"] });
	});

	it("needs the path outside a terminal", async () => {
		const dir = await tempDir();
		const result = await cli(["new", ...flags], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Missing the path/);
		expect(result.stderr).toContain("bartleby new demo");
	});

	it("refuses an empty path, instead of writing into the current folder", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "", ...flags], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Could not use "" as the path/);
		expect(await readdir(dir)).toEqual([]);
	});

	it("rejects an author website that isn't a full address", async () => {
		const dir = await tempDir();
		const result = await cli(
			["new", "demo", ...flags, "--author-website", "suzenfylke.com"],
			{ cwd: dir },
		);
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			'Could not use "suzenfylke.com" as the author website: it should be a full web address that starts with https:// or http://.\nPass --author-website with a full address, such as --author-website https://example.com.\n',
		);
		expect((await snapshotTree(dir)).size).toBe(0);
	});

	it("uses no registry outside a terminal when none is given", async () => {
		const dir = await tempDir();
		await cli(["new", "demo", ...flags], { cwd: dir });
		const dependabot = await read(
			path.join(dir, "demo"),
			".github/dependabot.yml",
		);
		expect(
			[...dependabot.matchAll(/ecosystem: (\S+)/g)].map((m) => m[1]),
		).toEqual(["github-actions"]);
	});

	it("writes nothing with --dry-run and leaves out the next steps", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "demo", ...flags, "--dry-run"], {
			cwd: dir,
		});
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("Would write demo/README.md (new)\n");
		expect(result.stdout).not.toContain("Next");
		expect((await snapshotTree(dir)).size).toBe(0);
	});
});
