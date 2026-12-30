import { execFileSync } from "node:child_process";
import { rm } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";
import { project, RANGE, read, WORKFLOW, write } from "../project.js";

describe("bartleby update", () => {
	it("sets the range in an edited workflow, and prints where to find what changed since", async () => {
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
			site_url: "https://suzenfylke.com/demo",
		});
	});

	it.each([
		["package.json", "github:codesue/lantern", "codesue/fork"],
		["the origin remote", undefined, "codesue/lantern"],
	])("offers the repository from %s", async (from, repository, origin) => {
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
		const piped = await cli(["update"], { cwd });
		expect(piped.stderr).toContain(
			`  repository = "${address}" (from ${from})\n`,
		);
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
		["site_url", "site_url", "it"],
		["tagline|author|site_url", "tagline, author, or site_url", "them"],
	])(
		"outside a terminal, reports that %s is missing and changes nothing",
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
				`Could not find ${listed} in bartleby.toml: the project page needs ${it}, and Bartleby only asks questions when it runs in a terminal.\nRun bartleby update in a terminal to be asked for ${it}, or add ${it} to bartleby.toml first.\n\nBartleby suggests:\n  site_url = "https://codesue.github.io/demo/" (from the repository's address)\n`,
			);
			expect(await snapshotTree(cwd)).toEqual(before);
		},
	);

	describe("with the fonts from before 0.4.0", () => {
		const OLD_CSS = '@font-face { src: url("fonts/HankenGrotesk.woff2"); }\n';

		async function oldStyles() {
			const cwd = await tempDir();
			await cli(["add", "styles"], { cwd });
			await rm(path.join(cwd, "styles/fonts"), { recursive: true });
			await write(cwd, {
				"styles/fonts.css": OLD_CSS,
				"styles/fonts/HankenGrotesk.woff2": "old",
			});
			return cwd;
		}

		it("adds the fonts that the new fonts.css uses, and prints how to delete the old ones", async () => {
			const cwd = await oldStyles();
			const result = await cli(["update", "--force"], { cwd });
			expect(result.stdout).toContain(
				"\n\nBartleby's styles no longer use some of the fonts in this project. If nothing else here uses them, delete them:\n  rm styles/fonts/HankenGrotesk.woff2\n\n",
			);
			const css = await read(cwd, "styles/fonts.css");
			const files = await snapshotTree(path.join(cwd, "styles"));
			const used = [...css.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]);
			expect(used.length).toBeGreaterThan(0);
			for (const font of used) expect(files.has(font ?? "")).toBe(true);
			expect(files.has("fonts/HankenGrotesk.woff2")).toBe(true);
		});

		it("adds none if you keep your fonts.css", async () => {
			const cwd = await oldStyles();
			const before = await snapshotTree(cwd);
			const dry = await cli(["update", "--dry-run"], {
				cwd,
				prompter: new FakePrompter(),
			});
			expect(dry.stdout).toContain(
				"Would write styles/fonts/HankenGrotesk-Latin.woff2 (new, if you replace styles/fonts.css)\n",
			);
			const change = /fonts\.css \((adds .*)\)/.exec(dry.stdout)?.[1];
			const question = `styles/fonts.css already exists. Replacing it ${change}. Replace it?`;
			const prompter = new FakePrompter({ [question]: "no" });
			const result = await cli(["update"], { cwd, prompter });
			expect(prompter.asked).toEqual([question]);
			expect(result.stdout).not.toContain("woff2");
			expect(await snapshotTree(cwd)).toEqual(before);
		});
	});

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

	it("reports a directory with nothing to update", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Mine\n" });
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"Could not update this directory: it has no files that Bartleby updates.",
		);
	});
});
