import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { htmlProblems } from "../html.js";
import { project, read, WORKFLOW, write } from "../project.js";

const REPOSITORY = "https://github.com/me/demo";

/** The flags that answer what retire would ask, outside a terminal. */
const RETIRE = ["retire", "--repository", REPOSITORY, "--date", "2026-12-23"];

const CHANGELOG = [
	"# Changelog",
	"",
	"## Unreleased",
	"",
	"## 0.4.1 - 2026-11-30",
	"",
	"- Fixed a thing.",
	"",
	"## 0.1.0 - 2026-01-02",
	"",
	"- The first release.",
	"",
].join("\n");

/** CHANGELOG with a change that was never released. */
const UNRELEASED = CHANGELOG.replace(
	"## Unreleased\n",
	"## Unreleased\n\n- Never released.\n",
);

const NOTICE =
	"I stopped working on Demo on December 23, 2026. You can still use [0.4.1](https://www.npmjs.com/package/@me/demo/v/0.4.1), the final release, but I won't fix bugs or publish updates. The [repository](https://github.com/me/demo) is read-only.";

/** A project made with new, published to npm as @me/demo, whose final release is 0.4.1. */
async function released() {
	const cwd = await project();
	for (const file of ["bartleby.toml", "site/index.md"]) {
		const text = await read(cwd, file);
		const saved = "https://github.com/codesue/demo";
		await write(cwd, { [file]: text.replaceAll(saved, REPOSITORY) });
	}
	await write(cwd, {
		"CHANGELOG.md": CHANGELOG,
		"package.json": '{\n\t"name": "@me/demo",\n\t"version": "0.5.0-dev.0"\n}\n',
	});
	return cwd;
}

/** Runs git in `cwd`, committing as a test user. */
function git(cwd: string, ...args: string[]) {
	execFileSync(
		"git",
		[
			"-c",
			"user.name=Test",
			"-c",
			"user.email=test@example.com",
			"-c",
			"commit.gpgsign=false",
			...args,
		],
		{ cwd, stdio: "pipe" },
	);
}

/** `cwd` committed on main in a new git repository. */
function commitAll(cwd: string) {
	git(cwd, "init", "-q", "-b", "main");
	git(cwd, "add", "-A");
	git(cwd, "commit", "-q", "-m", "Start");
}

describe("bartleby retire", () => {
	it("adds the notice below the README's tagline and the page's title, and a Retired section in place of an empty Unreleased", async () => {
		const cwd = await released();
		const result = await cli(RETIRE, { cwd });
		expect(result).toEqual({
			code: 0,
			stdout: [
				"Updated README.md (adds the retirement notice)",
				"Updated site/index.md (adds the retirement notice)",
				"Updated CHANGELOG.md (adds a Retired section)",
				"Updated bartleby.toml (saves retired_on and final_release)",
				"Wrote .bartleby/drafts/farewell/next-steps.md",
				"Wrote .bartleby/.gitignore",
				"",
				"Next, commit the notice on main and push it:",
				"  git add README.md site/index.md CHANGELOG.md bartleby.toml",
				"  git commit -m 'docs: retire Demo'",
				"  git push",
				"",
				"Then publish the page:",
				"  gh workflow run pages.yml --ref main",
				"",
				"Deprecate every version on npm, so npm warns anyone who installs it:",
				"  npm deprecate @me/demo 'Demo is retired. Its final release is 0.4.1.'",
				"",
				"When the page shows the notice, archive the repository so that it becomes read-only:",
				"  gh repo archive",
				"",
				"To announce it, run:",
				"  bartleby draft post farewell",
				"  bartleby draft microblog farewell",
				"  bartleby draft newsletter farewell",
				"",
				"These steps are also in .bartleby/drafts/farewell/next-steps.md, in case you want to finish later.",
				"",
			].join("\n"),
			stderr: "",
		});
		expect(
			await read(cwd, ".bartleby/drafts/farewell/next-steps.md"),
		).toContain("\n```sh\ngh workflow run pages.yml --ref main\n```\n");

		expect(await read(cwd, "README.md")).toMatch(
			/^# Demo\n\nDoes a thing\.\n\n> \[!IMPORTANT\]\n> \*\*Retired\.\*\* (.+)\n\nIt does the thing for you\.\n/,
		);
		expect(await read(cwd, "README.md")).toContain(`**Retired.** ${NOTICE}\n`);
		expect(await read(cwd, "site/index.md")).toMatch(
			/^# Demo\n\n<aside class="retired" aria-label="Project status">\n<p><strong>Retired\.<\/strong> I stopped working on Demo on <time datetime="2026-12-23">December 23, 2026<\/time>\. You can still use <a href="https:\/\/www\.npmjs\.com\/package\/@me\/demo\/v\/0\.4\.1">0\.4\.1<\/a>, .+<\/p>\n<\/aside>\n\nIt does the thing for you\.\n/,
		);
		expect(await read(cwd, "CHANGELOG.md")).toBe(
			CHANGELOG.replace(
				"## Unreleased\n",
				"## Retired - 2026-12-23\n\nDemo is retired, and its repository is read-only. The final release is 0.4.1.\n",
			),
		);
		const toml = await read(cwd, "bartleby.toml");
		expect(toml).toContain('\nrepository = "https://github.com/me/demo"\n');
		expect(toml).toMatch(
			/\nretired_on = "2026-12-23"\nfinal_release = "0\.4\.1"\n$/,
		);
	});

	it("builds a page with the notice that passes the HTML checks", async () => {
		const cwd = await released();
		await cli(RETIRE, { cwd });
		expect(await cli(["build", "site"], { cwd })).toMatchObject({ code: 0 });
		const html = await read(cwd, "_site/index.html");
		expect(html).toContain(
			'<aside class="retired" aria-label="Project status">',
		);
		expect(await htmlProblems("index.html", html)).toEqual([]);
	});

	it("keeps changes under Unreleased below the Retired section, and warns when it can't ask", async () => {
		const cwd = await released();
		await write(cwd, { "CHANGELOG.md": UNRELEASED });
		const warning =
			"Warning: CHANGELOG.md lists changes under Unreleased that were never released. They stay there, below the Retired section. To release them first, ";
		const dryRun = await cli([...RETIRE, "--dry-run"], { cwd });
		expect(dryRun.stderr).toBe(
			`${warning}run bartleby release, then bartleby retire.\n`,
		);
		const result = await cli(RETIRE, { cwd });
		expect(result.stderr).toBe(
			`${warning}undo what bartleby retire changed, then run bartleby release and bartleby retire again.\n`,
		);
		expect(await read(cwd, "CHANGELOG.md")).toContain(
			"read-only. The final release is 0.4.1.\n\n## Unreleased\n\n- Never released.\n\n## 0.4.1",
		);
	});

	it("asks in a terminal before it retires a project with changes under Unreleased", async () => {
		const cwd = await released();
		await write(cwd, { "CHANGELOG.md": UNRELEASED });
		const question =
			"CHANGELOG.md lists changes under Unreleased that were never released. Retire the project without releasing them?";
		const before = await snapshotTree(cwd);
		const no = new FakePrompter({ [question]: "no" });
		expect(await cli(RETIRE, { cwd, prompter: no })).toEqual({
			code: 0,
			stdout:
				"Nothing was written. Run bartleby release, then run bartleby retire again.\n",
			stderr: "",
		});
		expect(no.asked).toEqual([question]);
		expect(no.offered[question]).toBe("no");
		expect(await snapshotTree(cwd)).toEqual(before);

		const yes = new FakePrompter({ [question]: "yes", "--alternative": "" });
		const result = await cli(RETIRE, { cwd, prompter: yes });
		expect(result.stderr).toBe("");
		expect(result.stdout).toContain("Updated CHANGELOG.md");
	});

	it("writes that the project was retired before its first release when the changelog has none", async () => {
		const cwd = await project();
		const result = await cli(RETIRE, { cwd });
		expect(result.stdout).not.toContain("npm deprecate");
		expect(await read(cwd, "README.md")).toContain(
			`> **Retired.** I stopped working on Demo on December 23, 2026, before its first release. The [repository](${REPOSITORY}) is read-only.\n`,
		);
		expect(await read(cwd, "CHANGELOG.md")).toMatch(
			/\n## Retired - 2026-12-23\n\nDemo was retired before its first release, and its repository is read-only\.\n$/,
		);
	});

	it("puts the notice under the title when there's no tagline under it, and ends it with an alternative", async () => {
		const cwd = await released();
		await write(cwd, { "README.md": "# Demo\n\nSomething else.\n" });
		await cli(
			[
				...RETIRE,
				"--alternative",
				"Tangerine",
				"--alternative-url",
				"https://example.com/tangerine",
			],
			{ cwd },
		);
		expect(await read(cwd, "README.md")).toBe(
			`# Demo\n\n> [!IMPORTANT]\n> **Retired.** ${NOTICE} For something similar, try [Tangerine](https://example.com/tangerine).\n\nSomething else.\n`,
		);
		expect(await read(cwd, "site/index.md")).toContain(
			' For something similar, try <a href="https://example.com/tangerine">Tangerine</a>.</p>\n',
		);
	});

	it.each([
		["below an underlined title", "Demo\n====\n\n", "Text.\n"],
		[
			"above a title in HTML, not inside a code block",
			"",
			"<h1>Demo</h1>\n\n```sh\n# install it\n```\n",
		],
		[
			"above a title in HTML, not under a later heading",
			"",
			"<h1>Demo</h1>\n\n# Install\n",
		],
	])("puts the README's notice %s", async (_, above, below) => {
		const cwd = await released();
		await write(cwd, { "README.md": above + below });
		await cli(RETIRE, { cwd });
		expect(await read(cwd, "README.md")).toBe(
			`${above}> [!IMPORTANT]\n> **Retired.** ${NOTICE}\n\n${below}`,
		);
	});

	it("reads the final release from a heading such as ## v0.4.1", async () => {
		const cwd = await released();
		const text = CHANGELOG.replace("## 0.4.1", "## v0.4.1");
		await write(cwd, { "CHANGELOG.md": text });
		await cli(RETIRE, { cwd });
		expect(await read(cwd, "README.md")).toContain(NOTICE);
		expect(await read(cwd, "bartleby.toml")).toContain(
			'final_release = "0.4.1"\n',
		);
	});

	it("quotes names a shell would act on in the commands it prints", async () => {
		const cwd = await released();
		await write(cwd, {
			"package.json": '{ "name": "demo; id", "version": "0.5.0-dev.0" }\n',
		});
		const { stdout } = await cli([...RETIRE, "--name", 'The "$(id)" demo'], {
			cwd,
		});
		expect(stdout).toContain(
			`  git commit -m 'docs: retire The "$(id)" demo'\n`,
		);
		expect(stdout).toContain("  npm deprecate 'demo; id' '");
	});

	it("asks in a terminal for the repository, the final release, and an alternative", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"README.md": "# Demo\n",
			"bartleby.toml": 'name = "Demo"\n',
		});
		const prompter = new FakePrompter({
			"--repository": REPOSITORY,
			"--final-release": "v0.4.1",
			"--alternative": "Tangerine",
			"--alternative-url": "",
		});
		const result = await cli(["retire", "--date", "2026-12-23"], {
			cwd,
			prompter,
		});
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual([
			"--repository",
			"--final-release",
			"--alternative",
			"--alternative-url",
		]);
		expect(await read(cwd, "README.md")).toContain(
			"You can still use 0.4.1, the final release, but I won't fix bugs or publish updates. The [repository](https://github.com/me/demo) is read-only. For something similar, try Tangerine.\n",
		);
		expect(await read(cwd, "bartleby.toml")).toMatch(
			/\nregistries = \[\]\nretired_on = "2026-12-23"\nfinal_release = "0\.4\.1"\nalternative = "Tangerine"\n$/,
		);
		expect(result.stdout).not.toContain("gh workflow run");
		expect(result.stdout).toContain(
			"Then archive the repository so that it becomes read-only:\n  gh repo archive\n",
		);
	});

	it("needs --final-release outside a terminal when there's no changelog, and takes none", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Demo\n" });
		const missing = await cli([...RETIRE, "--name", "Demo"], { cwd });
		expect(missing.code).toBe(2);
		expect(missing.stderr).toContain("Missing a value for --final-release");
		expect((await cli(["retire"], { cwd })).stderr).toContain(
			"Missing values for --name, --repository, and --final-release",
		);

		const none = [...RETIRE, "--name", "Demo", "--final-release", "none"];
		expect((await cli(none, { cwd })).code).toBe(0);
		expect(await read(cwd, "README.md")).toContain("before its first release");
		expect(await read(cwd, "bartleby.toml")).not.toContain("final_release");
	});

	it("doesn't need a tagline it can read when there's no README to put the notice in", async () => {
		const cwd = await released();
		await rm(path.join(cwd, "README.md"));
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace(/^tagline = .*$/m, "tagline = 5"),
		});
		expect(await read(cwd, "bartleby.toml")).toContain("tagline = 5\n");
		const result = await cli(RETIRE, { cwd });
		expect(result.stderr).toBe("");
		expect(result.code).toBe(0);
		expect(await read(cwd, "site/index.md")).toContain("Retired.");
	});

	it("recommends the alternative saved in bartleby.toml, without asking", async () => {
		const cwd = await released();
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": `${toml}alternative = "Tangerine"\nalternative_url = "https://example.com/tangerine"\n`,
		});
		const prompter = new FakePrompter();
		await cli(RETIRE, { cwd, prompter });
		expect(prompter.asked).toEqual([]);
		expect(await read(cwd, "README.md")).toContain(
			"For something similar, try [Tangerine](https://example.com/tangerine).\n",
		);
	});

	it("in a git repository, links to the GitHub release and publishes the page from the release branch", async () => {
		const cwd = await released();
		commitAll(cwd);
		git(cwd, "tag", "v0.4.1");
		git(cwd, "branch", "release/0.4");
		const result = await cli(RETIRE, { cwd });
		expect(await read(cwd, "README.md")).toContain(
			`[0.4.1](${REPOSITORY}/releases/tag/v0.4.1)`,
		);
		expect(result.stdout).toContain(
			[
				"Then publish the page from release/0.4, so its footer keeps 0.4.1:",
				"  git switch release/0.4",
				"  git cherry-pick --no-commit main",
				"  git restore --source=HEAD --staged --worktree bartleby.toml",
				"  git commit -m 'docs: retire Demo'",
				"  git push",
				"  gh workflow run pages.yml --ref release/0.4",
				"",
				"If git reports a conflict in bartleby.toml, the git restore command resolves it.",
				"",
			].join("\n"),
		);
	});

	it("prints a step to publish the page on the site's host when there's no Pages workflow", async () => {
		const cwd = await released();
		await rm(path.join(cwd, WORKFLOW));
		const { stdout } = await cli(RETIRE, { cwd });
		expect(stdout).toContain(
			[
				"Then publish the page on the site's host. If you upload the site yourself, build it first:",
				"  bartleby build site",
				"",
			].join("\n"),
		);
		expect(stdout).toContain(
			"When the page shows the notice, archive the repository so that it becomes read-only:\n  gh repo archive\n",
		);
		expect(stdout).not.toContain("gh workflow run");
	});

	it("puts the notice on the release branch when there's no Pages workflow", async () => {
		const cwd = await released();
		await rm(path.join(cwd, WORKFLOW));
		commitAll(cwd);
		git(cwd, "tag", "v0.4.1");
		git(cwd, "branch", "release/0.4");
		const { stdout } = await cli(RETIRE, { cwd });
		expect(stdout).toContain(
			[
				"Then put the notice on release/0.4, so the page's footer keeps 0.4.1:",
				"  git switch release/0.4",
				"  git cherry-pick --no-commit main",
				"  git restore --source=HEAD --staged --worktree bartleby.toml",
				"  git commit -m 'docs: retire Demo'",
				"  git push",
				"",
				"If git reports a conflict in bartleby.toml, the git restore command resolves it.",
				"",
				"Then publish the page on the site's host. If you upload the site yourself, build it first:",
				"  bartleby build site",
				"",
			].join("\n"),
		);
	});

	it("runs a Pages workflow that builds the page with the project's own script", async () => {
		const cwd = await released();
		await write(cwd, { [WORKFLOW]: "steps:\n  - run: npm run site\n" });
		const { stdout } = await cli(RETIRE, { cwd });
		expect(stdout).toContain(
			"Then publish the page:\n  gh workflow run pages.yml --ref main\n",
		);
	});

	it("prints nothing about publishing a page with no address saved and no Pages workflow", async () => {
		const cwd = await tempDir();
		await write(cwd, { "site/index.md": "# Demo\n" });
		const { code, stdout } = await cli(
			[...RETIRE, "--name", "Demo", "--final-release", "none"],
			{ cwd },
		);
		expect(code).toBe(0);
		expect(stdout).not.toContain("build site");
		expect(stdout).toContain("Then archive the repository");
	});

	it("links to the package instead of a release when the repository isn't on GitHub", async () => {
		const cwd = await released();
		commitAll(cwd);
		git(cwd, "tag", "v0.4.1");
		const gitlab = "https://gitlab.com/me/demo";
		await cli(["retire", "--repository", gitlab], { cwd });
		const readme = await read(cwd, "README.md");
		expect(readme).toContain(
			"[0.4.1](https://www.npmjs.com/package/@me/demo/v/0.4.1)",
		);
		expect(readme).toContain(`The [repository](${gitlab}) is read-only.`);
	});

	it("stops a release, and check doesn't ask for an Unreleased section, once the project is retired", async () => {
		const cwd = await released();
		await cli(RETIRE, { cwd });
		const release = await cli(["release", "0.5.0"], { cwd });
		expect(release.code).toBe(1);
		expect(release.stderr).toContain(
			"This project was retired on 2026-12-23: the date is in bartleby.toml, and a retired project gets no new releases.",
		);
		expect((await cli(["check"], { cwd })).stdout).not.toContain("Unreleased");
	});

	describe("stops before writing anything", () => {
		it("when the project is already retired", async () => {
			const cwd = await released();
			await cli(RETIRE, { cwd });
			const result = await cli(RETIRE, { cwd });
			expect(result.code).toBe(1);
			expect(result.stderr).toContain(
				"This project was retired on 2026-12-23: the date is in bartleby.toml, and the notice goes in only once.\nTo write a farewell post, run bartleby draft post farewell.",
			);
		});

		it("on a branch other than main", async () => {
			const cwd = await released();
			commitAll(cwd);
			git(cwd, "switch", "-q", "-c", "feature");
			const result = await cli(RETIRE, { cwd });
			expect(result.code).toBe(1);
			expect(result.stderr).toContain(
				"Could not retire this project on feature: changes go on main first.",
			);
		});

		it("when the Pages workflow builds the page with a Bartleby that has no styles for the notice", async () => {
			const cwd = await project("^0.0.1");
			const before = await read(cwd, "README.md");
			const result = await cli(RETIRE, { cwd });
			expect(result.code).toBe(1);
			expect(result.stderr).toContain(
				`${WORKFLOW} builds the page with Bartleby ^0.0.1, which has no styles for the notice.\nRun bartleby update`,
			);
			expect(await read(cwd, "README.md")).toBe(before);
		});

		it("in a directory with no README, changelog, or page", async () => {
			const result = await cli(RETIRE, { cwd: await tempDir() });
			expect(result.code).toBe(1);
			expect(result.stderr).toContain("Could not retire this directory");
		});

		it.each([
			[
				["--alternative-url", "https://example.com"],
				"Could not use --alternative-url",
			],
			[
				["--final-release", "0.5.0-rc.0"],
				'Could not use "0.5.0-rc.0" as the final release',
			],
		])("with %j", async (flags, error) => {
			const result = await cli([...RETIRE, ...flags], {
				cwd: await released(),
			});
			expect(result.code).toBe(2);
			expect(result.stderr).toContain(error);
		});
	});
});
