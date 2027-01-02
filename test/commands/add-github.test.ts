import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";
import { project, write } from "../project.js";

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

const settings = async (dir: string) => parse(await read(dir, "bartleby.toml"));

/** The package-ecosystem lines of dependabot.yml. */
const ecosystems = async (dir: string) =>
	[
		...(await read(dir, ".github/dependabot.yml")).matchAll(
			/ecosystem: (\S+)/g,
		),
	].map((match) => match[1]);

const ADD = [
	"add",
	"github",
	"--repository",
	"https://github.com/codesue/demo",
];

describe("bartleby add github", () => {
	it("writes .github/ and saves the registries", async () => {
		const dir = await tempDir();
		const result = await cli([...ADD, "--registries", "npm"], {
			cwd: dir,
		});
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Wrote .github/ISSUE_TEMPLATE/bug.md",
				"Wrote .github/ISSUE_TEMPLATE/idea.md",
				"Wrote .github/PULL_REQUEST_TEMPLATE.md",
				"Wrote .github/dependabot.yml",
				"Wrote .github/workflows/publish.yml",
				"Wrote .github/SECURITY.md",
				"Wrote bartleby.toml (saves repository and registries)",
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
				"After you commit the workflows, lock each action in them to an exact version:",
				"  gh extension install github/gh-actions-lock",
				"  gh actions-lock",
				"  git add .github/workflows",
				'  git commit -m "chore: lock the actions"',
				"",
				"To learn more about locking actions:",
				"  https://codesue.github.io/bartleby/docs/locking-actions/",
				"",
				"After the repository is public, turn on private vulnerability reporting, so people can use the form that .github/SECURITY.md links to:",
				"  gh api -X PUT repos/codesue/demo/private-vulnerability-reporting",
				"",
				"To learn what to check before you make the repository public, and what else to do after:",
				"  https://codesue.github.io/bartleby/docs/going-public/",
				"",
				"npm can't trust a workflow until the package exists, so publish the first version by hand. Then set up trusted publishing and approval:",
				"  https://codesue.github.io/bartleby/docs/publishing/",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(await ecosystems(dir)).toEqual(["github-actions", "npm"]);
		expect(await settings(dir)).toEqual({
			repository: "https://github.com/codesue/demo",
			registries: ["npm"],
		});
		expect(await read(dir, ".github/PULL_REQUEST_TEMPLATE.md")).toContain(
			"I'm not accepting pull requests for this project.",
		);
	});

	it("writes no publish workflow for no registry", async () => {
		const dir = await tempDir();
		const result = await cli([...ADD, "--registries", "none"], {
			cwd: dir,
		});
		expect(result.stdout).not.toContain("publish");
		await expect(read(dir, ".github/workflows/publish.yml")).rejects.toThrow(
			/ENOENT/,
		);
	});

	it("prints how to set up publishing only when the workflow is new", async () => {
		const dir = await tempDir();
		const first = await cli([...ADD, "--registries", "pypi"], { cwd: dir });
		expect(first.stdout).toContain(
			"\nBefore the first release, set up trusted publishing and approval:\n",
		);
		const again = await cli(ADD, { cwd: dir });
		expect(again.stdout).toContain(
			"Left .github/workflows/publish.yml as it is (no changes)\n",
		);
		expect(again.stdout).not.toContain("trusted publishing");
	});

	it("warns about another workflow that publishes to the same registry", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, ".github/workflows"), { recursive: true });
		await writeFile(
			path.join(dir, ".github/workflows/publish-pypi.yml"),
			"      - uses: pypa/gh-action-pypi-publish@release/v1\n",
		);
		await writeFile(
			path.join(dir, ".github/workflows/npm.yml"),
			"      - run: npm publish\n",
		);
		const result = await cli([...ADD, "--registries", "pypi"], {
			cwd: dir,
		});
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			"Warning: .github/workflows/publish-pypi.yml publishes to PyPI, and so does .github/workflows/publish.yml, so two workflows would try to publish each release. Delete one of them.\n",
		);
	});

	it.each([
		["pnpm publish", "npm"],
		["pnpm -r publish", "npm"],
		["uv publish", "PyPI"],
		["poetry publish --build", "PyPI"],
	])("knows that %s publishes to %s", async (command, registry) => {
		const dir = await tempDir();
		await mkdir(path.join(dir, ".github/workflows"), { recursive: true });
		await writeFile(
			path.join(dir, ".github/workflows/release.yml"),
			`      - run: ${command}\n`,
		);
		const result = await cli([...ADD, "--registries", "npm,pypi"], {
			cwd: dir,
		});
		expect(result.stderr).toContain(
			`.github/workflows/release.yml publishes to ${registry}, and so does`,
		);
	});

	it.each([
		["PyPI, npm", ["npm", "pypi"], ["github-actions", "npm", "pip"]],
		["none", [], ["github-actions"]],
	])("reads --registries %j", async (flag, saved, listed) => {
		const dir = await tempDir();
		await cli([...ADD, "--registries", flag], { cwd: dir });
		expect(await settings(dir)).toMatchObject({ registries: saved });
		expect(await ecosystems(dir)).toEqual(listed);
	});

	it.each(["", "npm,cargo", "none,npm"])(
		"rejects --registries %j",
		async (flag) => {
			const dir = await tempDir();
			const result = await cli([...ADD, "--registries", flag], {
				cwd: dir,
			});
			expect(result.code).toBe(2);
			expect(result.stderr).toMatch(/^Could not use ".*" as the registries/);
		},
	);

	it("detects the registries outside a terminal", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), '{ "name": "demo" }\n');
		await writeFile(
			path.join(dir, "pyproject.toml"),
			'[project]\nname = "demo"\n',
		);
		await cli(ADD, { cwd: dir });
		expect(await settings(dir)).toMatchObject({
			registries: ["npm", "pypi"],
		});
	});

	it("asks in a terminal, with the detected registries ticked", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), '{ "name": "demo" }\n');
		const prompter = new FakePrompter({
			"--registries": "pypi",
			"--topics": "",
		});
		await cli(ADD, { cwd: dir, prompter });
		expect(prompter.asked).toEqual(["--topics", "--registries"]);
		expect(prompter.offered["--registries"]).toEqual(["npm"]);
		expect(await settings(dir)).toMatchObject({ registries: ["pypi"] });
	});

	it("doesn't ask again once its settings are saved", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "bartleby.toml"),
			'repository = "https://github.com/codesue/demo"\nregistries = []\ntopics = []\n',
		);
		const prompter = new FakePrompter();
		const result = await cli(["add", "github"], { cwd: dir, prompter });
		expect(prompter.asked).toEqual([]);
		expect(result.stdout).toContain("Left bartleby.toml as it is");
		expect(await ecosystems(dir)).toEqual(["github-actions"]);
	});

	it("reports a package.json it can't read", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "package.json"), "{ nope");
		const result = await cli(ADD, { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not read package\.json: it isn't valid JSON/,
		);
		expect(result.stderr).toContain(
			"Fix package.json, then run bartleby add github again.",
		);
	});

	it("offers the package's keywords as topics, and saves the answer", async () => {
		const dir = await tempDir();
		await writeFile(
			path.join(dir, "package.json"),
			'{ "keywords": ["Node.js", "static site", "nöje", "日本"] }\n',
		);
		const prompter = new FakePrompter({
			"--registries": "",
			"--topics": "node-js, CSS, css",
		});
		const result = await cli(ADD, { cwd: dir, prompter });
		expect(prompter.offered["--topics"]).toBe("node-js, static-site, noje");
		expect(await settings(dir)).toMatchObject({ topics: ["node-js", "css"] });
		expect(result.stdout).toContain(
			"\n  gh repo edit codesue/demo --add-topic node-js,css\n",
		);
	});

	it.each([
		["c++", /^Could not use "c\+\+" as a topic: GitHub doesn't accept it\./],
		["-css", /^Could not use "-css" as a topic/],
		["a".repeat(51), /^Could not use "a{51}" as a topic/],
		[
			Array.from({ length: 21 }, (_, i) => `t${i}`).join(","),
			/^Could not use 21 topics: a GitHub repository can have up to 20\./,
		],
	])("rejects --topics=%s", async (flag, message) => {
		const dir = await tempDir();
		const result = await cli([...ADD, `--topics=${flag}`], { cwd: dir });
		expect(result.code).toBe(2);
		expect(result.stderr).toMatch(message);
	});

	it("reports a saved topic that GitHub doesn't accept, before it writes", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "bartleby.toml"), 'topics = ["Node.js"]\n');
		const result = await cli(ADD, { cwd: dir });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not use the topic "Node\.js" from bartleby\.toml/,
		);
		await expect(read(dir, ".github/dependabot.yml")).rejects.toThrow(/ENOENT/);
	});

	describe("in a git repository", () => {
		const git = (dir: string, ...args: string[]) =>
			execFileSync("git", args, { cwd: dir });

		it("prints how to create the GitHub repository until there's an origin", async () => {
			const dir = await tempDir();
			git(dir, "init", "--quiet");
			const create =
				"\nNext, commit your work. Then create the repository on GitHub with the gh CLI, and push to it.";
			const first = await cli(ADD, { cwd: dir });
			expect(first.stdout).toContain(create);
			const again = await cli(ADD, { cwd: dir });
			expect(again.stdout).toContain(create);
		});

		it("sets the details of the repository that origin leads to, and only when they change", async () => {
			const dir = await tempDir();
			git(dir, "init", "--quiet");
			git(dir, "remote", "add", "origin", "https://github.com/codesue/demo");
			await writeFile(
				path.join(dir, "bartleby.toml"),
				'tagline = "It\'s a demo."\nsite_url = "https://codesue.github.io/demo/"\n',
			);
			const topics = ["--topics", "css,fonts"];
			const first = await cli([...ADD, ...topics], { cwd: dir });
			expect(first.stdout).toContain(
				[
					"Next, set the repository's description, website, and topics on GitHub with the gh CLI:",
					"  gh repo edit codesue/demo --description 'It'\\''s a demo.' --homepage https://codesue.github.io/demo/ --add-topic css,fonts",
					"",
				].join("\n"),
			);
			expect(first.stdout).not.toContain("gh repo create");

			// A file that's written again changes nothing on GitHub.
			await rm(path.join(dir, ".github/dependabot.yml"));
			const again = await cli([...ADD, ...topics], { cwd: dir });
			expect(again.stdout).toContain("Wrote .github/dependabot.yml\n");
			expect(again.stdout).not.toContain("gh repo");
			const fewer = await cli([...ADD, "--topics", "css"], { cwd: dir });
			expect(fewer.stdout).toContain("--add-topic css --remove-topic fonts\n");
			const empty = await cli([...ADD, "--topics", ""], { cwd: dir });
			expect(empty.stdout).toContain("/demo/ --remove-topic css\n");
			// "none" is a topic like any other.
			const none = await cli([...ADD, "--topics", "none"], { cwd: dir });
			expect(none.stdout).toContain("/demo/ --add-topic none\n");
		});

		it("prints nothing for a repository with no details to set", async () => {
			const dir = await tempDir();
			git(dir, "init", "--quiet");
			git(dir, "remote", "add", "origin", "https://github.com/codesue/demo");
			const result = await cli(ADD, { cwd: dir });
			expect(result.stdout).not.toContain("Next,");
		});
	});

	it.each([".github/SECURITY.md", "SECURITY.md", "docs/SECURITY.md"])(
		"leaves the project's own %s alone, even with --force",
		async (file) => {
			const dir = await tempDir();
			await write(dir, { [file]: "Write to me.\n" });
			const result = await cli([...ADD, "--force"], { cwd: dir });
			expect(result.stdout).not.toContain("SECURITY.md");
			expect(result.stdout).not.toContain("private-vulnerability-reporting");
			expect(await read(dir, file)).toBe("Write to me.\n");
			if (file !== ".github/SECURITY.md")
				await expect(read(dir, ".github/SECURITY.md")).rejects.toThrow(
					/ENOENT/,
				);
		},
	);

	it("writes a security policy that check and update leave alone", async () => {
		const cwd = await project();
		const policy = await read(cwd, ".github/SECURITY.md");
		expect(policy).toContain(
			"(https://github.com/codesue/demo/security/advisories/new)",
		);
		await write(cwd, {
			".github/SECURITY.md": policy.replace(/<!--.*-->/, "Mine."),
		});
		const check = await cli(["check"], { cwd });
		expect(check.stdout).not.toContain("SECURITY.md");
		await cli(["update", "--force"], { cwd });
		expect(await read(cwd, ".github/SECURITY.md")).toContain("Mine.");
	});

	it("stops on a repository whose name would run as a command", async () => {
		const address = "https://github.com/codesue/demo;ls";
		const rule =
			"names on GitHub have only letters, numbers, hyphens, underscores, and periods.\n";
		const cwd = await tempDir();
		const flag = await cli(["add", "github", "--repository", address], { cwd });
		expect(flag.code).toBe(2);
		expect(flag.stderr).toContain(
			`Could not use "${address}" as the repository: ${rule}`,
		);
		await write(cwd, { "bartleby.toml": `repository = "${address}"\n` });
		const saved = await cli(["add", "github"], { cwd });
		expect(saved.code).toBe(1);
		expect(saved.stderr).toContain(
			`Could not use repository = "${address}" from bartleby.toml: ${rule}`,
		);
		expect(flag.stdout + saved.stdout).toBe("");
		await write(cwd, { "bartleby.toml": "" });
		const prompter = new FakePrompter({ "--repository": address });
		await expect(cli(["add", "github"], { cwd, prompter })).rejects.toThrow(
			"Check the address: names on GitHub have only letters",
		);
	});

	it("prints no gh commands for a project that isn't on GitHub", async () => {
		const dir = await tempDir();
		const args = [
			"add",
			"github",
			"--repository",
			"https://codeberg.org/me/demo",
			"--registries",
			"npm",
		];
		const result = await cli(args, { cwd: dir });
		expect(result.code).toBe(0);
		expect(result.stdout).not.toMatch(/^ {2}gh /m);
		expect(result.stdout).not.toContain("SECURITY.md");
	});

	it.each([
		["bartleby.toml", 'license = "MIT"\n'],
		["LICENSE", "MIT License\n"],
	])("welcomes pull requests when %s has a license", async (file, text) => {
		const dir = await tempDir();
		await writeFile(path.join(dir, file), text);
		await cli([...ADD, "--registries", "none"], { cwd: dir });
		expect(await read(dir, ".github/PULL_REQUEST_TEMPLATE.md")).toContain(
			"What does this change, and why?",
		);
	});
});
