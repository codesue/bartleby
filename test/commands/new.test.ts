import { execFileSync } from "node:child_process";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import {
	cli,
	FakePrompter,
	snapshotTree,
	stepOrder,
	tempDir,
} from "../helpers.js";
import { markdownProblems } from "../markdown.js";

const flags = [
	"--name",
	"Demo",
	"--tagline",
	"Does a thing.",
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
	"moss",
];

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const FILES = [
	"README.md",
	"CHANGELOG.md",
	"RELEASING.md",
	"docs/index.md",
	"site/index.md",
	".github/workflows/pages.yml",
	".github/ISSUE_TEMPLATE/bug.md",
	".github/ISSUE_TEMPLATE/idea.md",
	".github/PULL_REQUEST_TEMPLATE.md",
	".github/dependabot.yml",
	".github/SECURITY.md",
];

const STEPS = ".bartleby/next-steps/setup.md";

describe("bartleby new", () => {
	it("makes a directory with every file, .gitignore, and bartleby.toml", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "demo", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
		expect(result.stdout.split("\n\nThen create the repository")[0]).toBe(
			[
				...FILES.map((file) => `Wrote demo/${file}`),
				"Wrote demo/.gitignore",
				"Wrote demo/bartleby.toml (saves name, tagline, author, author_website, repository, site_url, initial, accent, docs_directory, registries, and version)",
				`Wrote demo/${STEPS}`,
				"Wrote demo/.bartleby/.gitignore",
				"",
				"Next, start a git repository and commit the new files:",
				"  cd demo",
				"  git init -b main",
				"  git add .",
				'  git commit -m "chore: start the project"',
			].join("\n"),
		);

		const demo = path.join(dir, "demo");
		expect([...(await snapshotTree(demo)).keys()].sort()).toEqual(
			[
				...FILES,
				".gitignore",
				"bartleby.toml",
				STEPS,
				".bartleby/.gitignore",
			].sort(),
		);
		expect(parse(await read(demo, "bartleby.toml"))).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			author: "Suzen Fylke",
			author_website: "https://suzenfylke.com",
			repository: "https://github.com/codesue/demo",
			site_url: "https://suzenfylke.com/demo/",
			initial: "D",
			accent: "moss",
			docs_directory: "docs",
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

	it("prints every step and saves it in setup.md, in the order to do them", async () => {
		const dir = await tempDir();
		const args = ["new", "demo", ...flags, "--registries", "npm"];
		const { stdout } = await cli(args, { cwd: dir });
		const steps = await read(path.join(dir, "demo"), STEPS);
		expect(steps).toBe(
			`# Next steps for this project

These steps are from \`bartleby new\`. Bartleby doesn't run them, or keep track of the ones you've done.

Next, start a git repository and commit the new files:

\`\`\`sh
cd demo
git init -b main
git add .
git commit -m "chore: start the project"
\`\`\`

Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:

\`\`\`sh
gh repo create codesue/demo --private --source . --push
gh repo edit codesue/demo --description 'Does a thing.' --homepage https://suzenfylke.com/demo/
\`\`\`

If the repository is on GitHub already, run these instead of gh repo create:

\`\`\`sh
git remote add origin https://github.com/codesue/demo.git
git push -u origin main
\`\`\`

If the site won't be on GitHub Pages, delete .github/workflows/pages.yml. To publish the site on another host:

<https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md>

After you commit the workflows, lock each action in them to an exact version:

\`\`\`sh
gh extension install github/gh-actions-lock
gh actions-lock
git add .github/workflows
git commit -m "chore: lock the actions"
\`\`\`

To learn more about locking actions:

<https://codesue.github.io/bartleby/docs/locking-actions/>

Before you publish the docs, write the first page in docs/index.md. Describe what Demo does, how to install it, and how to try it. Then list your other pages under Contents.

To learn more about writing docs:

<https://codesue.github.io/bartleby/docs/docs-site/>

To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:

\`\`\`md
## Docs

- [Getting started](../docs/index.md): Install it and try it.
\`\`\`

To preview the page and docs locally, run:

\`\`\`sh
bartleby build site
bartleby preview site
\`\`\`

If the site will be on GitHub Pages, change these in the repository's Settings before you publish it:

- Under Pages, set Source to GitHub Actions.
- Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.
- In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.

To change them with the gh CLI instead:

<https://codesue.github.io/bartleby/docs/github-pages/>

Before the first release, make a package.json with the same version as bartleby.toml, and commit it with package-lock.json. The publish workflow needs both:

\`\`\`sh
npm init --init-version 0.1.0-dev.0
npm install --package-lock-only
git add package.json package-lock.json
git commit -m "chore: add package.json"
\`\`\`

npm can't trust a workflow until the package exists, so publish the first version by hand. Then set up trusted publishing and approval:

<https://codesue.github.io/bartleby/docs/publishing/>

After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:

\`\`\`sh
gh api -X PUT repos/codesue/demo/private-vulnerability-reporting
\`\`\`

To learn what to check before you make the repository public, and what else to do after:

<https://codesue.github.io/bartleby/docs/going-public/>
`,
		);
		expect(await markdownProblems(STEPS, steps)).toEqual([]);
		// The same lines, apart from the Markdown and where they're saved.
		const [, ...printed] = stdout.split(/\n(?=Next, )/);
		const plain = (text: string) =>
			text
				.split("\n")
				.map((line) => line.trim().replace(/^- (?!\[)|^<|>$/g, ""))
				.filter((line) => line && !line.startsWith("```"));
		expect(plain(printed.join("\n"))).toEqual([
			...plain(steps.slice(steps.indexOf("Next, "))),
			`These steps are also in demo/${STEPS}, in case you want to finish later.`,
		]);
	});

	it("with registries, writes the publish workflow and saves how to set it up", async () => {
		const dir = await tempDir();
		const result = await cli(
			["new", "demo", ...flags, "--registries", "npm,pypi"],
			{ cwd: dir },
		);
		expect(result.stdout).toContain(
			"Wrote demo/.github/workflows/publish.yml\n",
		);
		expect(await read(path.join(dir, "demo"), STEPS)).toContain(
			"\n\nBefore the first release, set up trusted publishing and approval for PyPI. For npm, publish the first version by hand, then do the same:\n\n<https://codesue.github.io/bartleby/docs/publishing/>\n\n",
		);
		const workflow = await read(
			path.join(dir, "demo"),
			".github/workflows/publish.yml",
		);
		expect(workflow).toContain("npm stage publish");
		expect(workflow).toContain("pypa/gh-action-pypi-publish");
	});

	it("leaves out the step to make a package.json for a project that's only on PyPI", async () => {
		const dir = await tempDir();
		const args = ["new", ".", ...flags, "--registries", "pypi"];
		await cli(args, { cwd: dir });
		expect(await read(dir, STEPS)).not.toContain("package.json");
	});

	it("writes the same files as the add commands", async () => {
		const made = await tempDir();
		await cli(["new", "demo", ...flags, "--registries", "npm"], { cwd: made });

		const added = await tempDir();
		const add = (args: string[]) => cli(["add", ...args], { cwd: added });
		await add(["readme", ...flags.slice(0, 6)]);
		// add github saves the registries, which add changelog then reads.
		await add([
			"github",
			"--repository",
			"https://github.com/codesue/demo",
			"--registries",
			"npm",
		]);
		await add(["changelog"]);
		await add(["site", ...flags]);
		await add(["docs"]);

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

	it("refuses a directory with files in it, and suggests bartleby init", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "demo"));
		await writeFile(path.join(dir, "demo", "notes.txt"), "mine\n");
		const result = await cli(["new", "demo", ...flags], { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not make a new project in demo: that directory already has files in it\.\n.*bartleby init in demo/,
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

	it("writes into an empty directory, and the current one without cd", async () => {
		const dir = await tempDir();
		const result = await cli(["new", ".", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain("Wrote README.md\n");
		expect(result.stdout).toMatch(
			/Next, start a git repository and commit the new files:\n {2}git init -b main\n/,
		);
	});

	it("writes into a clone of an empty repository, and leaves out git init", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, ".git"));
		await writeFile(path.join(dir, ".DS_Store"), "");
		const result = await cli(["new", ".", ...flags], { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toContain("git init");
		expect(result.stdout).toContain(
			"Next, commit the new files:\n  git add .\n",
		);
		expect(await read(dir, STEPS)).toContain("\ngh repo create codesue/demo ");
	});

	it("pushes to origin in a clone, and sets the repository's details", async () => {
		const dir = await tempDir();
		const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
		git("init", "--quiet");
		git("remote", "add", "origin", "https://github.com/codesue/demo");
		const args = ["new", ".", ...flags, "--topics", "css,fonts"];
		const result = await cli(args, { cwd: dir });
		expect(result.stdout).toContain(
			[
				"Next, commit the new files and push them:",
				"  git add .",
				'  git commit -m "chore: start the project"',
				"  git push -u origin main",
				"",
			].join("\n"),
		);
		const steps = await read(dir, STEPS);
		expect(steps).toContain(
			"\nThen set the repository's description, website, and topics on GitHub with the gh CLI:\n\n```sh\ngh repo edit codesue/demo --description 'Does a thing.' --homepage https://suzenfylke.com/demo/ --add-topic css,fonts\n```\n",
		);
		expect(steps).not.toContain("gh repo create");
	});

	it("offers the origin of its own repository, and not of one around it", async () => {
		const dir = await tempDir();
		const git = (...args: string[]) => execFileSync("git", args, { cwd: dir });
		git("init", "--quiet");
		git("remote", "add", "origin", "git@github.com:codesue/lantern.git");
		const others = flags.toSpliced(flags.indexOf("--repository"), 2);
		for (const [directory, offered] of [
			[".", "https://github.com/codesue/lantern"],
			["demo", undefined],
		]) {
			const prompter = new FakePrompter({
				"--repository": "https://github.com/codesue/demo",
				"--registries": "",
				"--topics": "",
			});
			const args = ["new", directory ?? "", ...others, "--dry-run"];
			const result = await cli(args, { cwd: dir, prompter });
			expect(result.code).toBe(0);
			expect(prompter.offered["--repository"]).toBe(offered);
		}
	});

	it("leaves out the gh commands for a project that isn't on GitHub", async () => {
		const dir = await tempDir();
		const args = ["--repository", "https://codeberg.org/me/demo"];
		const result = await cli(["new", "demo", ...flags, ...args], { cwd: dir });
		expect(result.stdout).toContain("\n  git init -b main\n");
		const steps = await read(path.join(dir, "demo"), STEPS);
		expect(steps).not.toMatch(/^gh /m);
	});

	it("quotes the directory in the cd step so a shell reads it literally", async () => {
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
			"--author": "Suzen Fylke",
			"--author-website": "https://suzenfylke.com",
			"--repository": "https://github.com/codesue/demo",
			"--site-url": "https://suzenfylke.com/demo/",
			"--initial": "D",
			"--accent": "teal",
			"--registries": "npm",
			"--topics": "css, fonts",
		});
		const result = await cli(["new"], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"path",
			"--name",
			"--tagline",
			"--author",
			"--author-website",
			"--repository",
			"--topics",
			"--registries",
			"--site-url",
			"--initial",
			"--accent",
		]);
		expect(prompter.asked).toEqual(stepOrder(prompter));
		const settings = parse(await read(path.join(dir, "demo"), "bartleby.toml"));
		expect(settings).toMatchObject({
			accent: "teal",
			registries: ["npm"],
			topics: ["css", "fonts"],
		});
	});

	it("groups only the questions that flags didn't answer", async () => {
		const prompter = new FakePrompter({ "--accent": "teal", "--topics": "" });
		// Leaves out --accent.
		const answered = [...flags.slice(0, -2), "--registries", "none"];
		const cwd = await tempDir();
		await cli(["new", "demo", ...answered], { cwd, prompter });
		expect(prompter.asked).toEqual(["--topics", "--accent"]);
		expect(prompter.asked).toEqual(stepOrder(prompter));
	});

	it("adds the docs as add docs does, and they build", async () => {
		const made = await tempDir();
		await cli(["new", "demo", ...flags], { cwd: made });
		const added = await tempDir();
		await cli(["add", "site", ...flags], { cwd: added });
		await cli(["add", "docs"], { cwd: added });
		const demo = path.join(made, "demo");
		for (const file of ["docs/index.md", "site/index.md"])
			expect(await read(demo, file)).toBe(await read(added, file));

		const build = await cli(["build", "site"], { cwd: demo });
		expect(build.code).toBe(0);
		expect(build.stdout).toContain("Wrote _site/docs/index.html\n");
	});

	it.each([
		["--name", ""],
		["--author-website", "suzenfylke.com"],
		["--repository", "codesue/demo"],
		["--site-url", "suzenfylke.com/demo"],
		["--initial", "DD"],
		["--accent", "chartreuse"],
	])("rejects %s %j before it asks anything", async (flag, value) => {
		const dir = await tempDir();
		for (const command of [
			["new"],
			["init", "--add", "site"],
			["add", "site"],
		]) {
			const prompter = new FakePrompter();
			const args = [...command, flag, value];
			const result = await cli(args, { cwd: dir, prompter });
			expect(result.code).toBe(2);
			expect(result.stderr).toMatch(/^Could not use /);
			expect(prompter.asked).toEqual([]);
		}
		expect((await snapshotTree(dir)).size).toBe(0);
	});

	it("offers the current directory when it's empty", async () => {
		const dir = path.join(await tempDir(), "lantern");
		await mkdir(path.join(dir, ".git"), { recursive: true });
		// Enter alone picks the current directory, and offers its name.
		const prompter = new FakePrompter({
			path: "",
			"--name": "Lantern",
			"--topics": "",
			"--registries": "",
		});
		const result = await cli(["new", ...flags.slice(2)], {
			cwd: dir,
			prompter,
		});
		expect(result.code).toBe(0);
		expect(prompter.offered).toMatchObject({ path: ".", "--name": "lantern" });
		expect(result.stdout).toContain("Wrote README.md\n");
	});

	it("doesn't offer a current directory with files in it", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "notes.txt"), "mine\n");
		const prompter = new FakePrompter({
			path: "demo",
			"--topics": "",
			"--registries": "",
		});
		const result = await cli(["new", ...flags], { cwd: dir, prompter });
		expect(result.code).toBe(0);
		expect(prompter.offered.path).toBeUndefined();
		expect(result.stdout).toContain("Wrote demo/README.md\n");
	});

	it("needs the path outside a terminal, and suggests the current directory if it's empty", async () => {
		const dir = await tempDir();
		const empty = await cli(["new", ...flags], { cwd: dir });
		expect(empty.code).toBe(2);
		expect(empty.stderr).toMatch(/^Missing the path:/);
		expect(empty.stderr).toContain("as in bartleby new ., or");
		expect(await readdir(dir)).toEqual([]);

		await writeFile(path.join(dir, "notes.txt"), "mine\n");
		const full = await cli(["new", ...flags], { cwd: dir });
		expect(full.code).toBe(2);
		expect(full.stderr).toContain("as in bartleby new demo, or");
	});

	it("names the missing flags along with a missing path", async () => {
		const cwd = await tempDir();
		await writeFile(path.join(cwd, "notes.txt"), "mine\n");
		const result = await cli(["new"], { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Missing the path, and values for --name, --tagline, --author, --author-website, --repository, --site-url, --initial, and --accent: Bartleby only asks questions when it runs in a terminal.\nPass them all, as in bartleby new demo --name VALUE, or run the command in a terminal.\n",
		);
	});

	it("refuses an empty path, instead of writing into the current directory", async () => {
		const dir = await tempDir();
		const result = await cli(["new", "", ...flags], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(/^Could not use "" as the path/);
		expect(await readdir(dir)).toEqual([]);
	});
});
