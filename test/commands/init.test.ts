import { execFileSync } from "node:child_process";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { report } from "../../src/messages.js";
import {
	cli,
	FakePrompter,
	snapshotTree,
	stepOrder,
	tempDir,
} from "../helpers.js";
import { read, write } from "../project.js";

const MIT_TEXT = "MIT License\n\nCopyright (c) 2026 Suzen Fylke\n";
const LICENSE_QUESTION =
	"The license in package.json is MIT, but there's no license file. Add one?";

/** Answers for everything the README and project page need. */
const answers = {
	"--name": "Demo",
	"--tagline": "Does a thing.",
	"--author": "Suzen Fylke",
	"--author-website": "https://suzenfylke.com",
	"--repository": "https://github.com/codesue/demo",
	"--site-url": "https://suzenfylke.com/demo/",
	"--initial": "D",
	"--accent": "teal",
	"--registries": "npm",
	"--topics": "css",
};
const flags = Object.entries(answers).flat();
/** The flags for the project page, which leave out the registries and topics. */
const SITE_FLAGS = flags.slice(0, flags.indexOf("--registries"));
const REPOSITORY = ["--repository", "https://github.com/codesue/demo"];
const CHANGELOG_FLAGS = ["--name", "Mine", "--registries", "none"];
/** Adds only the changelog, which has no steps of its own. */
const ADD_CHANGELOG = ["init", "--add", "changelog", ...CHANGELOG_FLAGS];

const STEPS = ".bartleby/next-steps/setup.md";
const SAVED = `These steps are also in ${STEPS}, in case you want to finish later.`;

/** The first line of each saved step. */
async function stepTexts(cwd: string): Promise<string[]> {
	const [, ...paragraphs] = (await read(cwd, STEPS))
		.trimEnd()
		.replaceAll(/```\w+\n[\s\S]*?\n```/g, "")
		.split(/\n{2,}/);
	// The first paragraph is about the file.
	return paragraphs.slice(1).filter((text) => /^[A-Zn]/.test(text));
}

/** The project's files, without the steps that init saves and add doesn't. */
async function withoutSteps(cwd: string) {
	const tree = await snapshotTree(cwd);
	tree.delete(STEPS);
	tree.delete(".bartleby/.gitignore");
	return tree;
}

/** A directory with a file in it that has nothing to do with Bartleby. */
async function withNotes(): Promise<string> {
	const cwd = await tempDir();
	await write(cwd, { "notes.txt": "Mine.\n" });
	return cwd;
}

describe("bartleby init, in a project with files", () => {
	it("asks what to add, then only for what that needs", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"README.md": "# Mine\n",
			"CHANGELOG.md": "# Changelog\n\n- Mine.\n",
			".gitignore": "/site/\n",
			LICENSE: MIT_TEXT,
		});
		const replace =
			/^CHANGELOG\.md already exists\. Replacing it .* Replace it\?$/;
		const prompter = new FakePrompter({
			"--add": "github,changelog",
			"--name": "Mine",
			"--repository": "https://github.com/codesue/demo",
			"--registries": "",
			"--topics": "",
		});
		const choose = prompter.choose.bind(prompter);
		prompter.choose = async (question) => {
			if (replace.test(question.message)) return "no";
			return choose(question);
		};
		const result = await cli(["init"], { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"--add",
			"--name",
			"--repository",
			"--topics",
			"--registries",
		]);
		// The README is there, and .gitignore ignores site/, which the docs need too.
		expect(prompter.offered["--add"]).toEqual(["changelog", "github"]);
		expect(prompter.offered["--name"]).toBe("Mine");
		expect(result.stdout).toBe(
			[
				"Skipped CHANGELOG.md (you chose to keep it)",
				"Wrote RELEASING.md",
				"Wrote .github/ISSUE_TEMPLATE/bug.md",
				"Wrote .github/ISSUE_TEMPLATE/idea.md",
				"Wrote .github/PULL_REQUEST_TEMPLATE.md",
				"Wrote .github/dependabot.yml",
				"Wrote .github/SECURITY.md",
				"Wrote bartleby.toml (saves name, repository, registries, and topics)",
				`Wrote ${STEPS}`,
				"Wrote .bartleby/.gitignore",
				"",
				"Next, start a git repository:",
				"  git init -b main",
				"",
				"Commit your work. Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
				"  gh repo create codesue/demo --private --source . --push",
				"",
				"If the repository is on GitHub already, run these instead of gh repo create:",
				"  git remote add origin https://github.com/codesue/demo.git",
				"  git push -u origin main",
				"",
				"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
				"  gh api -X PUT repos/codesue/demo/private-vulnerability-reporting",
				"",
				"To learn what to check before you make the repository public, and what else to do after:",
				"  https://codesue.github.io/bartleby/docs/going-public/",
				"",
				"To see how this project differs from Bartleby, run:",
				"  bartleby check",
				"",
				SAVED,
				"",
			].join("\n"),
		);
		expect(await stepTexts(cwd)).toEqual([
			"Next, start a git repository:",
			"Commit your work. Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
			"If the repository is on GitHub already, run these instead of gh repo create:",
			"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
			"To learn what to check before you make the repository public, and what else to do after:",
			"To see how this project differs from Bartleby, run:",
		]);
		expect(await read(cwd, "README.md")).toBe("# Mine\n");
		expect(await read(cwd, ".github/PULL_REQUEST_TEMPLATE.md")).not.toContain(
			"not accepting",
		);
	});

	it("adds everything to an almost empty project, and offers answers from its files", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"package.json": JSON.stringify({
				name: "lantern",
				description: "A reading light for your terminal",
				author: "Suzen Fylke <suzen@example.com>",
				license: "MIT",
				repository: "codesue/demo",
			}),
		});
		const before = await read(cwd, "package.json");
		await write(cwd, { "package-lock.json": "{}\n" });
		const prompter = new FakePrompter({
			...answers,
			"--add": "readme,changelog,github,site",
			[LICENSE_QUESTION]: "yes",
		});
		const result = await cli(["init"], { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"--add",
			LICENSE_QUESTION,
			...stepOrder(prompter),
		]);
		expect(prompter.asked).toHaveLength(2 + Object.keys(answers).length);
		expect(prompter.offered).toMatchObject({
			"--add": ["readme", "changelog", "github", "site"],
			[LICENSE_QUESTION]: "no",
			"--name": "lantern",
			"--tagline": "A reading light for your terminal",
			"--author": "Suzen Fylke",
			"--site-url": "https://codesue.github.io/demo/",
			"--registries": ["npm"],
		});
		expect(result.stdout).toContain("Wrote LICENSE\n");
		expect(result.stdout).toContain("Wrote .gitignore (adds _site/)\n");
		expect(result.stdout.endsWith(`\n\n${SAVED}\n`)).toBe(true);
		const steps = await read(cwd, STEPS);
		expect(steps).toContain(
			"\ngh repo edit codesue/demo --description 'Does a thing.' --homepage https://suzenfylke.com/demo/ --add-topic css\n",
		);
		expect(steps).toContain("change these in the repository's Settings");
		expect(steps).toContain(report.publishNext(["npm"]).text);
		expect(steps).not.toContain(report.checkNext.text);
		expect(await read(cwd, "README.md")).toContain("[MIT License](LICENSE)");
		expect(parse(await read(cwd, "bartleby.toml"))).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			author: "Suzen Fylke",
			author_website: "https://suzenfylke.com",
			repository: "https://github.com/codesue/demo",
			site_url: "https://suzenfylke.com/demo/",
			initial: "D",
			accent: "teal",
			registries: ["npm"],
			topics: ["css"],
			license: "MIT",
		});
		expect(await read(cwd, "package.json")).toBe(before);

		const check = await cli(["check"], { cwd });
		expect(check.stdout).toContain("No problems found.");
	});

	it("warns about another workflow that publishes to the same registry", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			".github/workflows/release.yml": "      - run: npm publish\n",
		});
		const args = ["--add", "github", "--registries", "npm", ...REPOSITORY];
		const result = await cli(["init", ...args], { cwd });
		expect(result.code).toBe(0);
		expect(result.stderr).toContain(
			"Warning: .github/workflows/release.yml publishes to npm, and so does .github/workflows/publish.yml,",
		);
		expect(result.stdout).toContain("Wrote .github/workflows/publish.yml\n");
	});

	it("writes the same files as for a new project", async () => {
		const args = ["init", "--add", "readme,changelog,github,site,docs"];
		args.push("--license", "MIT", ...flags);
		const made = await tempDir();
		await cli(args, { cwd: made });
		const added = await withNotes();
		const result = await cli(args, { cwd: added });
		expect(result.code).toBe(0);
		const fromNew = await snapshotTree(made);
		const fromInit = await snapshotTree(added);
		fromInit.delete("notes.txt");
		expect([...fromInit.keys()].sort()).toEqual([...fromNew.keys()].sort());
		// A new project also has a version, more in .gitignore, and other first steps.
		const differs = ["bartleby.toml", ".gitignore", STEPS];
		for (const file of fromNew.keys())
			if (!differs.includes(file))
				expect(fromInit.get(file), file).toBe(fromNew.get(file));
	});

	it("adds only the docs to a project with a page, as add docs does", async () => {
		const files = { "site/index.md": "# Mine\n" };
		const cwd = await tempDir();
		await write(cwd, files);
		const prompter = new FakePrompter({ "--add": "docs", ...answers });
		const result = await cli(["init"], { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(["--add", "--name"]);
		// There's a site/ directory, and the docs never start ticked.
		expect(prompter.offered["--add"]).toEqual([
			"readme",
			"changelog",
			"github",
		]);

		const other = await tempDir();
		await write(other, files);
		await cli(["add", "docs", "--name", "Demo"], { cwd: other });
		expect(await withoutSteps(cwd)).toEqual(await snapshotTree(other));
	});

	it("adds the page that the docs need, and reports it", async () => {
		const cwd = await withNotes();
		const result = await cli(["init", "--add", "docs", ...SITE_FLAGS], { cwd });
		expect(result.code).toBe(0);

		const other = await withNotes();
		await cli(["add", "docs", ...SITE_FLAGS], { cwd: other });
		expect(result.stdout.startsWith(`${report.docsAddPage}\n`)).toBe(true);
		expect(await withoutSteps(cwd)).toEqual(await snapshotTree(other));
	});

	describe("the next steps", () => {
		const git = (cwd: string, ...args: string[]) =>
			execFileSync("git", args, { cwd });

		it("start with committing the changes, in a git repository", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			const args = ["init", "--add", "github", "--registries", "npm"];
			const result = await cli([...args, ...REPOSITORY], { cwd });
			expect(result.stdout).toContain(
				"\n\nNext, look over the changes, then commit them.\n\nThen create the repository",
			);
			expect(result.stdout.endsWith(`\n\n${SAVED}\n`)).toBe(true);
			expect((await stepTexts(cwd)).slice(0, 2)).toEqual([
				"Next, look over the changes, then commit them.",
				"Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
			]);
		});

		it("set the details of a repository with an origin after the commit", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			git(cwd, "remote", "add", "origin", "https://github.com/codesue/demo");
			await cli(["init", "--add", "site", ...SITE_FLAGS], { cwd });
			expect((await stepTexts(cwd)).slice(0, 2)).toEqual([
				"Next, look over the changes, then commit them.",
				"Then set the repository's description and website on GitHub with the gh CLI:",
			]);
		});

		it("are saved when there are only a few", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			const args = ["init", "--add", "github", "--registries", "none"];
			const result = await cli([...args, ...REPOSITORY], { cwd });
			expect(result.stdout.endsWith(`\n\n${SAVED}\n`)).toBe(true);
			expect(await stepTexts(cwd)).toEqual([
				"Next, look over the changes, then commit them.",
				"Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
				"If the repository is on GitHub already, run these instead of gh repo create:",
				"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
				"To learn what to check before you make the repository public, and what else to do after:",
			]);
		});

		it("are saved when there's only one", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			const result = await cli(ADD_CHANGELOG, { cwd });
			expect(result.stdout).toContain(
				`\nWrote ${STEPS}\nWrote .bartleby/.gitignore\n\nNext, look over the changes, then commit them.\n\n${SAVED}\n`,
			);
			expect(await stepTexts(cwd)).toEqual([
				"Next, look over the changes, then commit them.",
			]);
		});

		it("start with a git repository when there's none, even if that's the only step", async () => {
			const cwd = await withNotes();
			await cli(ADD_CHANGELOG, { cwd });
			expect(await stepTexts(cwd)).toEqual(["Next, start a git repository:"]);
		});

		it("leave out the commit when no files changed", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			const args = ["init", "--add", "github", "--registries", "none"];
			args.push(...REPOSITORY);
			await cli(args, { cwd });
			const result = await cli(args, { cwd });
			expect(result.stdout).not.toContain(report.commitChanges.text);
			expect((await stepTexts(cwd))[0]).toBe(
				"Next, commit your work. Then create the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:",
			);
		});

		it("aren't saved when there are none", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			// add writes the same files as init, and saves no steps.
			const added = await cli(["add", "changelog", ...CHANGELOG_FLAGS], {
				cwd,
			});
			expect(added.code).toBe(0);
			const before = await snapshotTree(cwd);
			const result = await cli(ADD_CHANGELOG, { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).not.toContain(STEPS);
			expect(await snapshotTree(cwd)).toEqual(before);
		});

		it("replace the ones from an earlier run", async () => {
			const cwd = await withNotes();
			await cli(["init", "--add", "site", ...SITE_FLAGS], { cwd });
			const result = await cli(["init", "--add", "docs"], { cwd });
			expect(result.stdout).toContain(
				`Updated ${STEPS} (replaces the steps from an earlier run)\n`,
			);
		});

		it("replace a longer list from an earlier run, however few there are", async () => {
			const cwd = await withNotes();
			git(cwd, "init", "--quiet");
			await cli(["init", "--add", "site", ...SITE_FLAGS], { cwd });
			expect((await stepTexts(cwd)).length).toBeGreaterThan(2);
			const result = await cli(ADD_CHANGELOG, { cwd });
			expect(result.stdout).toContain(
				`Updated ${STEPS} (replaces the steps from an earlier run)\n`,
			);
			expect(await stepTexts(cwd)).toEqual([
				"Next, look over the changes, then commit them.",
				"To see how this project differs from Bartleby, run:",
			]);
		});
	});

	it.each<[string, Record<string, string>, string | undefined]>([
		[
			"there's a docs/ directory",
			{ "docs/guide.md": "# Mine\n" },
			"there's already a docs/ directory",
		],
		[
			"the saved directory exists",
			{
				"bartleby.toml": 'docs_directory = "web"\n',
				"web/index.md": "# Mine\n",
			},
			"there's already a web/ directory",
		],
		[
			"they need a page and .gitignore ignores site/",
			{ ".gitignore": "/site\n" },
			"needs a project page, and .gitignore ignores site/",
		],
		[
			"they need a page and another tool might use site/",
			{ "site/index.html": "<p>Mine.</p>\n" },
			"needs a project page, and there's already a site/ directory",
		],
	])(
		"shows why the docs might not fit when %s",
		async (_name, files, reason) => {
			const cwd = await tempDir();
			await write(cwd, files);
			const prompter = new FakePrompter({ "--add": "" });
			const labels: (string | undefined)[] = [];
			const multiselect = prompter.multiselect.bind(prompter);
			prompter.multiselect = async (question) => {
				labels.push(...question.options.map(({ label }) => label));
				return multiselect(question);
			};
			await cli(["init"], { cwd, prompter });
			expect(prompter.offered["--add"]).not.toContain("docs");
			expect(labels).toContain(`Docs site (${reason})`);
		},
	);

	it("asks for the author when only the license needs it", async () => {
		const cwd = await tempDir();
		await write(cwd, { "package.json": '{ "license": "MIT" }' });
		const prompter = new FakePrompter({
			...answers,
			"--add": "github",
			[LICENSE_QUESTION]: "yes",
		});
		await cli(["init"], { cwd, prompter });
		expect(prompter.asked).toEqual([
			"--add",
			LICENSE_QUESTION,
			"--author",
			"--repository",
			"--topics",
			"--registries",
		]);
		expect(prompter.asked.slice(2)).toEqual(stepOrder(prompter));
		expect(await read(cwd, "LICENSE")).toContain("2026 Suzen Fylke");
	});

	it.each([
		["MIT", "To add one, run", " --license MIT"],
		["ISC", "Add a license file, then run", ""],
	])(
		"warns about %s in package.json when it can't ask, with a command that fixes its files",
		async (license, fix, flag) => {
			const cwd = await tempDir();
			await write(cwd, { "package.json": JSON.stringify({ license }) });
			const add = ["init", "--add", "readme,github,changelog"];
			const values = [
				...["--name", "Demo", "--tagline", "Does a thing."],
				...["--author", "Suzen Fylke"],
				...REPOSITORY,
			];
			const result = await cli([...add, ...values], { cwd });
			expect(result.code).toBe(0);
			expect(result.stderr).toBe(
				`Warning: the license in package.json is ${license}, but there's no license file, so this project has no license in README.md and .github/PULL_REQUEST_TEMPLATE.md. ${fix} bartleby init --add readme,github${flag} --force, which replaces files without asking. If the project has no license, remove it from package.json.\n`,
			);

			if (license === "ISC") await write(cwd, { LICENSE: "ISC License\n" });
			const rerun = ["init", "--add", "readme,github", "--force"];
			const fixed = await cli([...rerun, ...flag.split(" ").filter(Boolean)], {
				cwd,
			});
			expect(fixed.code).toBe(0);
			expect(fixed.stderr).not.toContain("license");
			for (const file of ["README.md", ".github/PULL_REQUEST_TEMPLATE.md"])
				expect(await read(cwd, file)).not.toMatch(
					/not have a license|no license/,
				);
		},
	);

	it("doesn't warn about a missing license file when it writes nothing about a license", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"package.json": '{ "license": "MIT" }',
			".github/PULL_REQUEST_TEMPLATE.md": "Mine.\n",
		});
		const result = await cli(["init", "--add", "github", ...REPOSITORY], {
			cwd,
		});
		expect(result.stderr).toBe("");
	});

	it("asks in a terminal before it goes on without a license file for a license it has no text for", async () => {
		const cwd = await tempDir();
		await write(cwd, { "package.json": '{ "license": "ISC" }' });
		const question =
			"The license in package.json is ISC, but there's no license file, so Bartleby will write its files for a project with no license. Continue?";
		const args = ["init", "--add", "github", "--registries", "none"];
		args.push("--topics", "", ...REPOSITORY);
		const no = new FakePrompter({ [question]: "no" });
		expect(await cli(args, { cwd, prompter: no })).toEqual({
			code: 0,
			stdout:
				"No files changed. Add a license file, then run bartleby init again.\n",
			stderr: "",
		});
		expect(no.offered[question]).toBe("no");
		expect([...(await snapshotTree(cwd)).keys()]).toEqual(["package.json"]);

		const yes = new FakePrompter({ [question]: "yes" });
		const result = await cli(args, { cwd, prompter: yes });
		expect(result.stderr).toBe("");
		expect(result.stdout).toContain("Wrote .github/PULL_REQUEST_TEMPLATE.md");
	});

	it("refuses to put another license beside the project's, even with --force", async () => {
		const cwd = await tempDir();
		await write(cwd, { COPYING: "GNU GENERAL PUBLIC LICENSE\n" });
		const args = ["--add", "github", "--license", "MIT", "--force"];
		const result = await cli(["init", ...args], { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toBe(
			"Could not add the MIT License: this project already has a different license in COPYING.\nLeave out --license to keep the license in COPYING.\n",
		);
		expect([...(await snapshotTree(cwd)).keys()]).toEqual(["COPYING"]);
	});

	it("writes nothing when nothing is ticked", async () => {
		for (const cwd of [await tempDir(), await withNotes()]) {
			const before = await snapshotTree(cwd);
			const prompter = new FakePrompter({ "--add": "" });
			const result = await cli(["init"], { cwd, prompter });
			expect(result).toEqual({
				code: 0,
				stdout: "You didn't choose anything to add, so no files changed.\n",
				stderr: "",
			});
			expect(await snapshotTree(cwd)).toEqual(before);
		}
	});

	it.each([
		[["init"], /^Missing a value for --add/],
		[
			["init", "--add", "readme,icon"],
			/^Could not add "readme,icon": bartleby init can add readme, changelog, github, site, and docs\./,
		],
		[
			["init", "--add", "changelog", "--author-website", "https://a.example"],
			/^Could not use --author-website: .*\nLeave out --author-website, or also add site\./,
		],
		[
			["init", "--add", "changelog", "--topics", "css"],
			/^Could not use --topics: .*\nLeave out --topics, or also add github\./,
		],
		[["init", "--add", "docs", "--topics", "css"], /^Could not use --topics: /],
	])("stops on %j outside a terminal", async (args, message) => {
		const cwd = await withNotes();
		const result = await cli(args, { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(message);
		expect([...(await snapshotTree(cwd)).keys()]).toEqual(["notes.txt"]);
	});
});
