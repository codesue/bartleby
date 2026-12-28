import { execFileSync } from "node:child_process";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { project, RANGE, read, WORKFLOW, write } from "../project.js";

describe("bartleby update", () => {
	it("sets the range in an edited workflow, and says what changed since", async () => {
		const cwd = await project("^0.1.0");
		const mine = `${await read(cwd, WORKFLOW)}# Mine.\n`;
		await write(cwd, { [WORKFLOW]: mine });
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain(
			`Updated ${WORKFLOW} (runs Bartleby ${RANGE})\n`,
		);
		expect(result.stdout).toMatch(
			/\n\nNext, check what changed in Bartleby since 0\.1\.0, in case something needs your input:\n {2}https:.*\n\nTo preview the page locally, run:\n {2}bartleby build site\n {2}bartleby preview site\n\nTo get fresh copies of Bartleby's files, .*\n$/,
		);
		expect(await read(cwd, WORKFLOW)).toBe(mine.replaceAll("^0.1.0", RANGE));
	});

	it("warns about another workflow that publishes to the same registry", async () => {
		const cwd = await project();
		await write(cwd, {
			".github/workflows/release.yml": "      - run: npm publish\n",
		});
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stderr).toContain(
			"Warning: .github/workflows/release.yml publishes to npm, and so does .github/workflows/publish.yml,",
		);
	});

	it("changes nothing in a project that's up to date", async () => {
		const cwd = await project(RANGE);
		const before = await snapshotTree(cwd);
		const result = await cli(["update"], { cwd });
		expect(await snapshotTree(cwd)).toEqual(before);
		expect(result.stdout).toMatch(/^(Left \S+ as it is \(no changes\)\n)+$/);
	});

	it("with --force, replaces Bartleby's files, but not yours or ones you removed", async () => {
		const cwd = await tempDir();
		const yours = {
			"README.md": "# Mine\n",
			"CHANGELOG.md": "# Mine\n",
			LICENSE: "Mine\n",
		};
		await write(cwd, {
			...yours,
			"RELEASING.md": "# Mine\n",
			"styles/bartleby.css": "/* old */\n",
		});
		const result = await cli(["update", "--force"], { cwd });
		expect(result.stdout).toMatch(
			/^Replaced RELEASING\.md .*\nReplaced styles\/bartleby\.css .*\nWrote bartleby\.toml \(saves registries\)\n\nNext, check what changed in Bartleby, in case/,
		);
		const files = await snapshotTree(cwd);
		expect([...files.keys()].sort()).toEqual(
			[
				...Object.keys(yours),
				"RELEASING.md",
				"bartleby.toml",
				"styles/bartleby.css",
			].sort(),
		);
		for (const [file, text] of Object.entries(yours))
			expect(await read(cwd, file)).toBe(text);
	});

	it("with --force, keeps the versions of the actions in publish.yml", async () => {
		const cwd = await project();
		const file = ".github/workflows/publish.yml";
		const bumped = (await read(cwd, file)).replace(
			"actions/setup-node@v7",
			"actions/setup-node@v99.1.0 # Mine.",
		);
		await write(cwd, { [file]: `${bumped}# An edit.\n` });
		const result = await cli(["update", "--force"], { cwd });
		expect(result.stdout).toContain(`Replaced ${file} (removes 1 line)\n`);
		expect(await read(cwd, file)).toBe(bumped);
	});

	it("asks for a setting the page needs, and leaves the saved ones as they are", async () => {
		const cwd = await project(RANGE);
		const toml = (await read(cwd, "bartleby.toml"))
			.replace(/^author_website = .*\n/m, "")
			.replace("suzenfylke.com/demo/", "suzenfylke.com/demo");
		await write(cwd, { "bartleby.toml": toml });
		const prompter = new FakePrompter({
			"--author-website": "https://example.com",
		});
		const result = await cli(["update"], { cwd, prompter });
		expect(prompter.asked).toEqual(["--author-website"]);
		expect(result.stdout).toContain(
			"Updated bartleby.toml (saves author_website)\n",
		);
		expect(parse(await read(cwd, "bartleby.toml"))).toMatchObject({
			author_website: "https://example.com",
			page_url: "https://suzenfylke.com/demo",
		});
	});

	it("renames url, as 0.2.0 called page_url, and keeps its value, comment, and place", async () => {
		const cwd = await project();
		const toml = (await read(cwd, "bartleby.toml")).replace(
			/^page_url = .*$/m,
			"$& # Where it lives.",
		);
		await write(cwd, { "bartleby.toml": toml.replace("page_url", "url") });
		const result = await cli(["update", "--no-input"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain(
			"Updated bartleby.toml (renames url to page_url)\n",
		);
		expect(await read(cwd, "bartleby.toml")).toBe(toml);
	});

	it("renames a setting and saves an answer in the same run", async () => {
		const cwd = await project();
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml
				.replace("page_url", "url")
				.replace(/^author_website = .*\n/m, ""),
		});
		const prompter = new FakePrompter({
			"--author-website": "https://suzenfylke.com",
		});
		const result = await cli(["update"], { cwd, prompter });
		expect(prompter.asked).toEqual(["--author-website"]);
		expect(result.stdout).toContain(
			"Updated bartleby.toml (renames url to page_url; saves author_website)\n",
		);
		expect(parse(await read(cwd, "bartleby.toml"))).toEqual(parse(toml));
	});

	it.each([
		["package.json", "github:codesue/lantern", "codesue/fork"],
		["origin when package.json has none", undefined, "codesue/lantern"],
	])("offers the repository from %s", async (_name, repository, origin) => {
		const cwd = await project();
		const git = (...args: string[]) => execFileSync("git", args, { cwd });
		git("init", "--quiet");
		git("remote", "add", "origin", `git@github.com:${origin}.git`);
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"package.json": JSON.stringify({ repository }),
			"bartleby.toml": toml.replace(/^repository = .*\n/m, ""),
		});
		const address = "https://github.com/codesue/lantern";
		const prompter = new FakePrompter({ "--repository": address });
		await cli(["update"], { cwd, prompter });
		expect(prompter.asked).toEqual(["--repository"]);
		expect(prompter.offered["--repository"]).toBe(address);
	});

	it("asks for the registries when a file depends on them", async () => {
		const cwd = await tempDir();
		await write(cwd, { "RELEASING.md": "# Mine\n", "package.json": "{}\n" });
		const prompter = new FakePrompter({ "--registries": "npm" });
		prompter.choose = async () => "no";
		await cli(["update"], { cwd, prompter });
		expect(prompter.asked).toEqual(["--registries"]);
		expect(await read(cwd, "bartleby.toml")).toContain(
			'registries = [ "npm" ]\n',
		);
	});

	it("updates styles in the directory saved as styles_directory", async () => {
		const cwd = await tempDir();
		await cli(["add", "styles", "--out", "look"], { cwd });
		await write(cwd, { "look/bartleby.css": "/* old */\n" });
		const check = await cli(["check"], { cwd });
		expect(check.stdout).toContain("look/bartleby.css isn't the same");
		const result = await cli(["update", "--force"], { cwd });
		expect(result.stdout).toContain("Replaced look/bartleby.css ");
	});

	it.each([
		["page_url", "page_url", "it"],
		["tagline|author|page_url", "tagline, author, or page_url", "them"],
	])(
		"outside a terminal, explains that %s is missing and changes nothing",
		async (keys, listed, it) => {
			const cwd = await project("^0.1.0");
			const toml = await read(cwd, "bartleby.toml");
			await write(cwd, {
				"bartleby.toml": toml.replace(
					new RegExp(`^(${keys}) = .*\n`, "gm"),
					"",
				),
			});
			const before = await snapshotTree(cwd);
			const result = await cli(["update"], { cwd });
			expect(result.code).toBe(2);
			expect(result.stderr).toBe(
				`Could not find ${listed} in bartleby.toml: the project page needs ${it}, and Bartleby only asks questions when it runs in a terminal.\nRun bartleby update in a terminal to be asked for ${it}, or add ${it} to bartleby.toml first.\n`,
			);
			expect(await snapshotTree(cwd)).toEqual(before);
		},
	);

	it("stops when the project runs a later Bartleby", async () => {
		const cwd = await project("^99.0.0");
		const before = await snapshotTree(cwd);
		const result = await cli(["update", "--force"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"its Pages workflow runs a later version, ^99.0.0.\nInstall the newest Bartleby",
		);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it.each(["0.1.0", "latest"])(
		"leaves a workflow that runs Bartleby %s as it is",
		async (runs) => {
			const cwd = await project(runs);
			const before = await read(cwd, WORKFLOW);
			const result = await cli(["update"], { cwd });
			expect(result.stdout).toContain(
				`Left ${WORKFLOW} as it is (it runs Bartleby ${runs}, not a range such as ${RANGE})\n`,
			);
			expect(await read(cwd, WORKFLOW)).toBe(before);
		},
	);

	it("explains a directory with nothing to update", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Mine\n" });
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"Could not update this directory: it has no files that Bartleby updates.",
		);
	});
});
