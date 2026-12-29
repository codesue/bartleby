import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, tempDir } from "../helpers.js";
import { read, write } from "../project.js";

const SETTINGS = `name = "Lantern"
tagline = "A quiet reader for your feeds."
site_url = "https://lantern.example/"
accent = "moss"
`;

const NEXT =
	"\nNext, add the picture to the <head> of your pages. The guide has the tags:\n  https://github.com/codesue/bartleby/blob/main/docs/identity.md#the-social-preview\n";

const add = ["add", "social-preview"];

async function project(settings = SETTINGS): Promise<string> {
	const cwd = await tempDir();
	await write(cwd, { "bartleby.toml": settings });
	return cwd;
}

const picture = (cwd: string, directory: string) =>
	readFile(path.join(cwd, directory, "social-preview.png"));

describe("bartleby add social-preview", () => {
	it("writes the picture to images/, saves the directory, and says how to use it the first time", async () => {
		const cwd = await project();
		expect(await cli(add, { cwd })).toEqual({
			code: 0,
			stdout: `Wrote images/social-preview.png\nUpdated bartleby.toml (saves social_preview_directory)\n${NEXT}`,
			stderr: "",
		});
		expect(await read(cwd, "bartleby.toml")).toBe(
			`${SETTINGS}social_preview_directory = "images"\n`,
		);

		const again = await cli(add, { cwd });
		expect(again.stdout).toMatch(/^Left images\/social-preview\.png as it is/);
		expect(again.stdout).not.toContain("Next");
	});

	it("draws the picture that build site draws", async () => {
		const cwd = await project(
			`${SETTINGS}author = "Ada"\nauthor_website = "https://example.com"\nrepository = "https://github.com/ada/lantern"\ninitial = "L"\n`,
		);
		await write(cwd, { "site/index.md": "# Lantern\n\nHello.\n" });
		await cli(["build", "site"], { cwd });
		await cli(add, { cwd });
		const drawn = await picture(cwd, "images");
		expect(drawn.equals(await picture(cwd, "_site"))).toBe(true);
	});

	it("writes to public/ if there is one, or to --out, which it saves", async () => {
		const cwd = await project();
		await mkdir(path.join(cwd, "public"));
		const first = await cli([...add, "--dry-run"], { cwd });
		expect(first.stdout).toContain("Would write public/social-preview.png");

		await cli([...add, "--out", "static/img"], { cwd });
		const again = await cli(add, { cwd });
		expect(again.stdout).toMatch(/^Left static\/img\/social-preview\.png as/);
	});

	it("asks for what isn't saved, and saves the answers", async () => {
		const cwd = await project('name = "Lantern"\n');
		const prompter = new FakePrompter({
			"--tagline": "A quiet reader.",
			"--site-url": "https://lantern.example",
			"--accent": "plum",
		});
		const result = await cli(add, { cwd, prompter });
		expect(result.code).toBe(0);
		expect(prompter.asked).toEqual(["--tagline", "--site-url", "--accent"]);
		expect(await read(cwd, "bartleby.toml")).toBe(
			'name = "Lantern"\ntagline = "A quiet reader."\nsite_url = "https://lantern.example/"\naccent = "plum"\nsocial_preview_directory = "images"\n',
		);
	});

	it("warns about a tagline that's cut short and characters that are left out, with a fix that works", async () => {
		const cwd = await project();
		const tagline = `日 ${"many long words ".repeat(12).trim()}`;
		const result = await cli([...add, "--tagline", tagline], { cwd });
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			`Warning: the tagline is ${[...tagline].length} characters, so social-preview.png cuts it short. Shorten it to 100 characters or fewer in bartleby.toml, then run bartleby add social-preview --force.\nWarning: the bundled Charter font doesn't have 日, so social-preview.png leaves it out.\n`,
		);
	});

	it("checks the flags before it asks anything", async () => {
		const cwd = await project("");
		const prompter = new FakePrompter({});
		const args = [...add, "--site-url", "lantern"];
		const result = await cli(args, { cwd, prompter });
		expect(result.code).toBe(2);
		expect(prompter.asked).toEqual([]);
	});

	it("says how to change the description and website on GitHub when they change", async () => {
		const cwd = await project(
			`${SETTINGS}repository = "https://github.com/ada/lantern"\n`,
		);
		const git = (...args: string[]) => execFileSync("git", args, { cwd });
		git("init", "--quiet");
		git("remote", "add", "origin", "https://github.com/ada/lantern");
		const first = await cli(add, { cwd });
		expect(first.stdout).not.toContain("gh repo");

		const flags = [
			...["--tagline", "Reads feeds."],
			...["--site-url", "https://new.example"],
		];
		const changed = await cli([...add, ...flags, "--force"], { cwd });
		expect(changed.stdout).toContain(
			"\nNext, set the repository's description and website on GitHub with the gh CLI:\n  gh repo edit ada/lantern --description 'Reads feeds.' --homepage https://new.example/\n",
		);
	});
});
