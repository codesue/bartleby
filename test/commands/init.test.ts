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
	"--summary": "It does the thing for you.",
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

describe("bartleby init", () => {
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
				"To see how this project differs from Bartleby, run:",
				"  bartleby check",
				"",
			].join("\n"),
		);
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
			"--add": ["readme", "changelog", "github", "site", "docs"],
			[LICENSE_QUESTION]: "no",
			"--name": "lantern",
			"--tagline": "A reading light for your terminal",
			"--author": "Suzen Fylke",
			"--site-url": "https://codesue.github.io/demo/",
			"--registries": ["npm"],
		});
		expect(result.stdout).toContain("Wrote LICENSE\n");
		expect(result.stdout).toContain("Wrote .gitignore (adds _site/)\n");
		expect(result.stdout).toContain(
			"\n  gh repo edit codesue/demo --description 'Does a thing.' --homepage https://suzenfylke.com/demo/ --add-topic css\n",
		);
		expect(result.stdout).toContain(
			"change these in the repository's Settings",
		);
		expect(result.stdout).toContain(report.publishNext(["npm"]).text);
		expect(result.stdout).not.toContain(report.checkNext.text);
		expect(await read(cwd, "README.md")).toContain("[MIT License](LICENSE)");
		expect(parse(await read(cwd, "bartleby.toml"))).toEqual({
			name: "Demo",
			tagline: "Does a thing.",
			summary: "It does the thing for you.",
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

	it("writes the same files as new", async () => {
		const made = await tempDir();
		await cli(["new", ".", ...flags, "--license", "MIT"], { cwd: made });
		const added = await tempDir();
		const args = ["--add", "readme,changelog,github,site,docs"];
		args.push("--license", "MIT");
		const result = await cli(["init", ...args, ...flags], { cwd: added });
		expect(result.code).toBe(0);
		const fromNew = await snapshotTree(made);
		const fromInit = await snapshotTree(added);
		expect([...fromInit.keys()].sort()).toEqual([...fromNew.keys()].sort());
		// new also saves a version and has more in .gitignore.
		for (const file of fromNew.keys())
			if (file !== "bartleby.toml" && file !== ".gitignore")
				expect(fromInit.get(file), file).toBe(fromNew.get(file));
	});

	it("adds only the docs to a project with a page, as add docs does", async () => {
		const files = { "site/index.md": "# Mine\n" };
		const cwd = await tempDir();
		await write(cwd, files);
		const prompter = new FakePrompter({ "--add": "docs", ...answers });
		const result = await cli(["init"], { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(["--add", "--name", "--summary"]);
		// There's a site/ directory, but no docs/.
		expect(prompter.offered["--add"]).toEqual([
			"readme",
			"changelog",
			"github",
			"docs",
		]);

		const other = await tempDir();
		await write(other, files);
		const values = ["--name", "Demo", "--summary", answers["--summary"]];
		const docs = await cli(["add", "docs", ...values], { cwd: other });
		expect(result.stdout.startsWith(docs.stdout)).toBe(true);
		expect(await snapshotTree(cwd)).toEqual(await snapshotTree(other));
	});

	it("adds the page that the docs need, and reports it", async () => {
		const cwd = await tempDir();
		const result = await cli(["init", "--add", "docs", ...SITE_FLAGS], { cwd });
		expect(result.code).toBe(0);

		const other = await tempDir();
		const docs = await cli(["add", "docs", ...SITE_FLAGS], { cwd: other });
		expect(result.stdout).toBe(`${report.docsAddPage}\n${docs.stdout}`);
		expect(await snapshotTree(cwd)).toEqual(await snapshotTree(other));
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
	])("starts with the docs unticked when %s", async (_name, files, reason) => {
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
	});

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
				...["--summary", "It does the thing for you."],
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
		const cwd = await tempDir();
		const prompter = new FakePrompter({ "--add": "" });
		const result = await cli(["init"], { cwd, prompter });
		expect(result).toEqual({
			code: 0,
			stdout: "You didn't choose anything to add, so no files changed.\n",
			stderr: "",
		});
		expect((await snapshotTree(cwd)).size).toBe(0);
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
		const cwd = await tempDir();
		const result = await cli(args, { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(message);
		expect((await snapshotTree(cwd)).size).toBe(0);
	});
});
