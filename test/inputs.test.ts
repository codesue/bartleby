import { describe, expect, it } from "vitest";
import { siteUrl } from "../src/inputs.js";
import { cli, snapshotTree, tempDir } from "./helpers.js";
import { write } from "./project.js";

describe("siteUrl", () => {
	it.each([
		["https://you.github.io/project", "https://you.github.io/project/"],
		["https://you.github.io/project/", "https://you.github.io/project/"],
		["https://example.com", "https://example.com/"],
		["  https://Example.com/a/b  ", "https://example.com/a/b/"],
		["https://example.com/index.html", "https://example.com/index.html"],
		["https://you.github.io/sketch.js", "https://you.github.io/sketch.js/"],
	])("reads %j as %j", (value, url) => {
		expect(siteUrl(value)).toBe(url);
	});
});

describe("outside a terminal", () => {
	const README = ["--name", "--tagline", "--summary", "--author"];
	const ICON = ["--initial", "--accent"];
	const SITE = [
		...README,
		"--author-website",
		"--repository",
		"--site-url",
		...ICON,
	];

	it.each<[string, string[]]>([
		["new demo", SITE],
		["add site", SITE],
		["add docs", SITE],
		["add readme", README],
		["add icon", ICON],
		["add changelog", ["--name"]],
		["add github", ["--repository"]],
		["init --add readme,github", [...README, "--repository"]],
		["init --add changelog,github", ["--name", "--repository"]],
		["init --add changelog --license mit", ["--name", "--author"]],
		["init --add site,github", SITE],
		["init --add docs", SITE],
		["draft post note", ["--title", "--description"]],
		["draft microblog farewell", ["--name", "--repository"]],
	])(
		"bartleby %s names every missing value at once, and only those",
		async (words, flags) => {
			const cwd = await tempDir();
			const args = words.split(" ");
			const all = await cli(args, { cwd });
			expect(all.code).toBe(2);
			const listed = all.stderr.split(":")[0]?.match(/--[a-z-]+/g);
			expect(listed).toEqual(flags);
			expect((await snapshotTree(cwd)).size).toBe(0);
		},
	);

	it("leaves out values saved in bartleby.toml", async () => {
		const cwd = await tempDir();
		await write(cwd, {
			"bartleby.toml": 'name = "Demo"\nauthor = "Ada"\naccent = "teal"\n',
		});
		const result = await cli(["add", "readme"], { cwd });
		expect(result.stderr).toBe(
			"Missing values for --tagline and --summary: Bartleby only asks questions when it runs in a terminal.\nPass each one with a value, or run the command in a terminal.\n",
		);
	});
});
