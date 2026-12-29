// The warning for a README that no longer matches bartleby.toml, which every
// command that can change the name, tagline, summary, or author shares.
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";
import { read, write } from "../project.js";

const SETTINGS = `name = "Lantern"
tagline = "A quiet reader for your feeds."
summary = "Lantern shows the feeds you follow as one calm list."
author = "Ada Lovelace"
author_website = "https://example.com"
repository = "https://github.com/codesue/lantern"
site_url = "https://codesue.github.io/lantern/"
initial = "L"
accent = "blue"
`;

const README = `# Lantern

A quiet reader for your feeds.

Lantern shows the feeds you follow
as one calm list.

## Copyright

Copyright © 2026 Ada Lovelace.
`;

const NEW_TAGLINE = ["--tagline", "Read the web slowly."];
const WARNING =
	"Warning: the tagline in README.md doesn't match bartleby.toml. Change it in README.md too.\n";

/** A project with these settings and this README, and any other files. */
async function project(readme = README, files: Record<string, string> = {}) {
	const cwd = await tempDir();
	await write(cwd, {
		"bartleby.toml": SETTINGS,
		"README.md": readme,
		...files,
	});
	return cwd;
}

describe("the warning for a README that doesn't match bartleby.toml", () => {
	const page = { "site/index.md": "# Lantern\n" };
	it.each([
		["add readme", NEW_TAGLINE, {}, "tagline"],
		["add site", NEW_TAGLINE, {}, "tagline"],
		["add social-preview", NEW_TAGLINE, {}, "tagline"],
		["add docs", NEW_TAGLINE, {}, "tagline"],
		["add changelog", ["--name", "Wick"], {}, "name"],
		["draft microblog farewell", ["--name", "Wick"], {}, "name"],
		["add docs", ["--summary", "It lists your feeds."], page, "summary"],
		["init --add readme", NEW_TAGLINE, {}, "tagline"],
		["init --add changelog", ["--name", "Wick"], {}, "name"],
		[
			"add readme",
			[
				...NEW_TAGLINE,
				...["--name", "Wick"],
				...["--summary", "It lists your feeds."],
				...["--author", "Grace Hopper"],
			],
			{},
			"name, tagline, summary, and author",
		],
	])("comes from %s %j", async (command, flags, files, values) => {
		const cwd = await project(README, files);
		const result = await cli([...command.split(" "), ...flags], { cwd });
		expect(result.code).toBe(0);
		const [match, them] = values.includes(" and ")
			? ["don't match", "them"]
			: ["doesn't match", "it"];
		expect(result.stderr).toBe(
			`Warning: the ${values} in README.md ${match} bartleby.toml. Change ${them} in README.md too.\n`,
		);
		expect(await read(cwd, "README.md")).toBe(README);
	});

	it("comes from retire, though the notice it adds has the new name", async () => {
		const cwd = await project();
		const command = ["retire", "--name", "Wick", "--final-release", "none"];
		const dryRun = await cli([...command, "--dry-run"], { cwd });
		expect(dryRun.stderr).toContain("the name in README.md wouldn't match");
		const result = await cli(command, { cwd });
		expect(result.code).toBe(0);
		expect(await read(cwd, "README.md")).toContain("stopped working on Wick");
		expect(result.stderr).toContain("the name in README.md doesn't match");
	});

	it("says in a dry run what the real run would leave", async () => {
		const cwd = await project();
		const command = ["add", "readme", ...NEW_TAGLINE, "--dry-run"];
		const result = await cli(command, { cwd });
		expect(result.stderr).toBe(
			"Warning: the tagline in README.md wouldn't match bartleby.toml. Change it in README.md too.\n",
		);
		// The real run asks whether to replace the README, so it might not be left.
		const prompter = new FakePrompter();
		const asks = await cli(command, { cwd, prompter });
		expect(asks.stderr).not.toContain("match");
		const forced = await cli([...command, "--force"], { cwd });
		expect(forced.stderr).not.toContain("match");
	});

	it("depends on whether you replace the README", async () => {
		const command = ["add", "readme", ...NEW_TAGLINE];
		const kept = await project();
		const answer = (value: string) => {
			const prompter = new FakePrompter();
			prompter.choose = async () => value;
			return prompter;
		};
		const no = await cli(command, { cwd: kept, prompter: answer("no") });
		expect(no.stderr).toContain(WARNING);
		const replaced = await project();
		const yes = await cli(command, { cwd: replaced, prompter: answer("yes") });
		expect(yes.stderr).not.toContain("match");
	});

	it.each([
		["never had the old value", "# Lantern\n\nMine.\n", NEW_TAGLINE],
		[
			"has the new value too",
			"# Lantern\n\nRead the web slowly.\n\nIt was: A quiet reader for your feeds.\n",
			NEW_TAGLINE,
		],
		[
			"has the new value, with the old one in it",
			"# Lantern Reader\n",
			["--name", "Lantern Reader"],
		],
		[
			"has the old value only inside another word",
			"# Lanterns\n",
			["--name", "Wick"],
		],
		["has a value that didn't change", README, ["--name", "Lantern"]],
	])("stays quiet when the README %s", async (_name, readme, flags) => {
		const cwd = await project(readme);
		const result = await cli(["add", "readme", ...flags], { cwd });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe("");
	});

	it("notices an old value that has the new one in it", async () => {
		const cwd = await project();
		const flags = ["--tagline", "A quiet reader"];
		const result = await cli(["add", "readme", ...flags], { cwd });
		expect(result.stderr).toBe(WARNING);
	});
});
