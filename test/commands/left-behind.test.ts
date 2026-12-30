// The warning for files that still have an old value after a command changes a
// setting, which init, retire, draft, and the add commands share.
import { describe, expect, it } from "vitest";
import { cli, FakePrompter } from "../helpers.js";
import { project, read, write } from "../project.js";

const CHANGELOG_NAME = ["add", "changelog", "--name", "Wick"];
const README_NAME = ["add", "readme", "--name", "Wick"];
const SITE_TAGLINE = ["add", "site", "--tagline", "Read the web slowly."];
/** What to do about a file that update replaces, outside a terminal. */
const UPDATE =
	"run bartleby update --dry-run --force to see the changes, then run it without --dry-run to make them";

describe("the warning for files with an old value", () => {
	it.each([
		[
			"add changelog",
			["--name", "Wick"],
			[
				"these files might still have the old name:",
				"  README.md, site/index.md, and docs/index.md: change them by hand",
			],
		],
		[
			"add changelog",
			["--registries", "npm,pypi"],
			[
				"these files might still have the old registries:",
				`  .github/dependabot.yml and .github/workflows/publish.yml: ${UPDATE}`,
			],
		],
		[
			"add changelog",
			["--registries", "none"],
			[
				"these files might still have the old registries:",
				`  .github/dependabot.yml: ${UPDATE}`,
				"  .github/workflows/publish.yml: delete it",
			],
		],
		[
			"add readme",
			["--name", "Wick", "--summary", "It lists your feeds."],
			[
				"these files might still have the old name or summary:",
				"  CHANGELOG.md, site/index.md, and docs/index.md: change them by hand",
				`  RELEASING.md: ${UPDATE}`,
			],
		],
		[
			"add github",
			["--repository", "https://github.com/you/wick"],
			[
				"these files might still have the old repository:",
				"  site/index.md and .github/SECURITY.md: change them by hand",
			],
		],
		[
			"init --add changelog",
			["--name", "Wick"],
			[
				"these files might still have the old name:",
				"  README.md, site/index.md, and docs/index.md: change them by hand",
			],
		],
		[
			"draft microblog farewell",
			["--name", "Wick"],
			[
				"these files might still have the old name:",
				"  README.md, CHANGELOG.md, site/index.md, and docs/index.md: change them by hand",
				`  RELEASING.md: ${UPDATE}`,
			],
		],
	])("comes from %s %j", async (command, flags, [lead, ...files]) => {
		const cwd = await project();
		const result = await cli([...command.split(" "), ...flags], { cwd });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(`Warning: ${[lead, ...files].join("\n")}\n`);
	});

	it("in a terminal, says to run update, which asks", async () => {
		const cwd = await project();
		const prompter = new FakePrompter();
		prompter.choose = async () => "yes";
		const result = await cli(README_NAME, { cwd, prompter });
		expect(result.stderr).toContain("\n  RELEASING.md: run bartleby update\n");
	});

	it("outside a terminal, suggests commands that replace the old value", async () => {
		const cwd = await project();
		expect((await cli(README_NAME, { cwd })).stderr).toContain(UPDATE);
		const old = await read(cwd, "RELEASING.md");

		const seen = await cli(["update", "--dry-run", "--force"], { cwd });
		expect(seen.stdout).toMatch(/^ {2}- .*Demo/m);
		expect(seen.stdout).toMatch(/^ {2}\+ .*Wick/m);
		expect(await read(cwd, "RELEASING.md")).toBe(old);

		await cli(["update", "--force"], { cwd });
		expect(await read(cwd, "RELEASING.md")).toContain("Wick");
	});

	it("covers the pictures that Bartleby drew, and not your own", async () => {
		const cwd = await project();
		await cli(["add", "icon"], { cwd });
		await cli(["add", "social-preview"], { cwd });
		await write(cwd, { "icons/favicon.png": "mine" });
		const result = await cli(["add", "site", "--accent", "plum"], { cwd });
		expect(result.stderr).toBe(
			[
				"Warning: these files might still have the old accent:",
				"  icons/favicon.svg and icons/apple-touch-icon.png: run bartleby add icon --force",
				"  images/social-preview.png: run bartleby add social-preview --force",
				"",
			].join("\n"),
		);
		// The icons in the old directory don't count as left behind.
		const moved = ["add", "icon", "--out", "public"];
		expect((await cli(moved, { cwd })).stderr).toBe("");
	});

	it("covers the author in a license", async () => {
		const cwd = await project();
		await cli(["init", "--add", "readme", "--license", "MIT", "--force"], {
			cwd,
		});
		const flags = ["--author", "Ada Lovelace"];
		const result = await cli(["add", "site", ...flags], { cwd });
		expect(result.stderr).toBe(
			"Warning: this file might still have the old author:\n  LICENSE: change it by hand\n",
		);
	});

	it("comes from retire, though the notice it adds has the new name", async () => {
		const cwd = await project();
		const command = ["retire", "--name", "Wick", "--final-release", "none"];
		const files = `\n  README.md, CHANGELOG.md, site/index.md, and docs/index.md: change them by hand\n  RELEASING.md: ${UPDATE}\n`;
		const dryRun = await cli([...command, "--dry-run"], { cwd });
		expect(dryRun.stderr).toBe(
			`Warning: these files would still have the old name:${files}`,
		);
		const result = await cli(command, { cwd });
		expect(await read(cwd, "README.md")).toContain("stopped working on Wick");
		expect(result.stderr).toBe(
			`Warning: these files might still have the old name:${files}`,
		);
	});

	it("says nothing if you stop the command", async () => {
		const cwd = await project();
		const prompter = new FakePrompter();
		prompter.choose = async () => "no";
		const result = await cli(CHANGELOG_NAME, { cwd, prompter });
		expect(result.stdout).toContain("Nothing was written");
		expect(result.stderr).toBe("");
	});

	it.each([
		[
			"has the old value among edits",
			"# Demo\n\nMine.\n",
			CHANGELOG_NAME,
			true,
		],
		[
			"has an old value that has the new one in it",
			"# Demo\n\nRead the web slowly.\n",
			["add", "site", "--tagline", "Read the web"],
			true,
		],
		[
			"has the old value across two lines",
			"# Demo\n\nDoes\na thing.\n",
			SITE_TAGLINE,
			true,
		],
		["never had the old value", "# Mine\n", CHANGELOG_NAME, false],
		[
			"has the new value too",
			"# Wick\n\nIt was: Demo.\n",
			CHANGELOG_NAME,
			false,
		],
		[
			"has the new value, with the old one in it",
			"# Demo Reader\n",
			["add", "changelog", "--name", "Demo Reader"],
			false,
		],
		[
			"has the old value only inside another word",
			"# Demos\n",
			CHANGELOG_NAME,
			false,
		],
	])(
		"looks for the old value in a README that %s",
		async (_name, readme, command, warns) => {
			const cwd = await project();
			if (readme.includes("Read the web slowly."))
				await cli(SITE_TAGLINE, { cwd });
			await write(cwd, { "README.md": readme });
			const result = await cli(command, { cwd });
			expect(result.code).toBe(0);
			expect(result.stderr.includes("README.md")).toBe(warns);
		},
	);

	it("looks for the old lines in a file that has no value word for word", async () => {
		const cwd = await project();
		const file = ".github/dependabot.yml";
		const command = ["add", "changelog", "--registries", "npm,pypi"];
		const settings = await read(cwd, "bartleby.toml");
		const edited = `# Mine.\n${await read(cwd, file)}`;
		await write(cwd, { [file]: edited });
		expect((await cli(command, { cwd })).stderr).toContain(file);

		await write(cwd, { "bartleby.toml": settings });
		await cli(["add", "github", "--registries", "npm,pypi", "--force"], {
			cwd,
		});
		const updated = `# Mine.\n${await read(cwd, file)}`;
		await write(cwd, { "bartleby.toml": settings, [file]: updated });
		expect((await cli(command, { cwd })).stderr).not.toContain(file);
	});

	it("leaves out the warning if another setting has a value Bartleby can't use", async () => {
		const cwd = await project();
		const settings = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": settings.replace(/^registries = .*$/m, "registries = 5"),
		});
		const result = await cli(["add", "docs", "--name", "Wick"], { cwd });
		expect(result).toMatchObject({ code: 0, stderr: "" });
	});
});
