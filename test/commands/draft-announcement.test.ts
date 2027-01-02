import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { TextQuestion } from "../../src/prompter.js";
import { cli, FakePrompter, tempDir } from "../helpers.js";

const CHANGELOG = [
	"# Changelog",
	"",
	"## Unreleased",
	"",
	"## [0.2.0] - 2026-12-15",
	"",
	"`demo greet` says **hello**, as in the [docs](https://example.com/docs).",
	"",
	"### Added",
	"",
	"- `demo greet` says hello, as in the [docs](https://example.com/docs).",
	"- **Bold** colors.",
	"",
	"## 0.1.0 - 2026-12-01",
	"",
	"- The first release.",
	"",
].join("\n");

const REPOSITORY = "https://github.com/me/demo";
const LINK = `${REPOSITORY}/releases/tag/v0.2.0`;

/** A project with a changelog, saved settings, and .bartleby/.gitignore. */
async function project(
	settings = `name = "Demo"\nrepository = "${REPOSITORY}"\n`,
) {
	const cwd = await tempDir();
	await writeFile(path.join(cwd, "CHANGELOG.md"), CHANGELOG);
	await mkdir(path.join(cwd, ".bartleby"));
	await writeFile(path.join(cwd, ".bartleby/.gitignore"), "*\n");
	await writeFile(path.join(cwd, "bartleby.toml"), settings);
	return {
		cwd,
		read: (file: string) => readFile(path.join(cwd, file), "utf8"),
	};
}

describe("bartleby draft <format> release", () => {
	it("writes a microblog post with the version's summary, as plain text, and the link to its notes", async () => {
		const { cwd, read } = await project();
		const result = await cli(
			["draft", "microblog", "release", "--release-version", "0.2.0"],
			{ cwd },
		);
		expect(result).toEqual({
			code: 0,
			stdout:
				"Wrote .bartleby/drafts/0.2.0/microblog.txt\n\nNext, finish the post, then post it yourself.\n",
			stderr: "",
		});
		expect(await read(".bartleby/drafts/0.2.0/microblog.txt")).toBe(
			[
				"Demo 0.2.0 is out.",
				"",
				"demo greet says hello, as in the docs.",
				"",
				LINK,
				"",
			].join("\n"),
		);
	});

	it.each([
		["microblog release", "demo-0-2-0-microblog.txt"],
		["newsletter release", "demo-0-2-0-newsletter.md"],
		["newsletter farewell", "retiring-demo-newsletter.md"],
	])(
		"writes a %s draft to the directory named by --out, and names it after what it's about",
		async (words, file) => {
			const { cwd, read } = await project();
			const args = ["draft", ...words.split(" "), "--out", "social"];
			if (words.endsWith("release")) args.push("--release-version", "0.2.0");
			const result = await cli(args, { cwd });
			expect(result.stdout).toMatch(`Wrote social/${file}\n\nNext, `);
			expect(await read(`social/${file}`)).toContain("Demo");
			expect(await read("bartleby.toml")).not.toContain("social");
		},
	);

	it.each([
		["post", "demo-0-2-0.md", ["--description", "What's new."]],
		["newsletter", "newsletter.md", []],
	])(
		"gives a %s full addresses for the summary's links to files, and warns about the rest",
		async (format, file, args) => {
			const { cwd, read } = await project();
			const summary =
				"[Settings](docs/settings.md) and [Themes](docs/themes.md), and [Added](#added).";
			await writeFile(
				path.join(cwd, "CHANGELOG.md"),
				`# Changelog\n\n## 0.2.0\n\n${summary}\n`,
			);
			await mkdir(path.join(cwd, "docs"));
			await writeFile(path.join(cwd, "docs/settings.md"), "# Settings\n");
			const result = await cli(
				["draft", format, "release", "--release-version", "0.2.0", ...args],
				{ cwd },
			);
			const draft = `.bartleby/drafts/0.2.0/${file}`;
			expect(await read(draft)).toContain(
				`[Settings](${REPOSITORY}/blob/v0.2.0/docs/settings.md) and [Themes](docs/themes.md), and [Added](#added).`,
			);
			expect(result.stderr).toBe(
				[
					`Warning: ${draft} links to docs/themes.md, and there's no such file. Fix the link there and in CHANGELOG.md.`,
					`Warning: ${draft} links to #added, which won't work in a ${format}. Change it to a full address.`,
					"",
				].join("\n"),
			);

			const microblog = await cli(
				["draft", "microblog", "release", "--release-version", "0.2.0"],
				{ cwd },
			);
			expect(microblog.stderr).toBe("");
		},
	);

	it("leaves all of the Markdown out of a microblog post", async () => {
		const { cwd, read } = await project();
		await writeFile(
			path.join(cwd, "CHANGELOG.md"),
			"## 0.2.0\n\nIt's *much* faster,\nas in [the test](https://example.com/a_(b)).\n",
		);
		await cli(["draft", "microblog", "release", "--release-version", "0.2.0"], {
			cwd,
		});
		expect(await read(".bartleby/drafts/0.2.0/microblog.txt")).toContain(
			"\n\nIt's much faster, as in the test.\n\n",
		);
	});

	it("writes a microblog post without changes when the version has no summary", async () => {
		const { cwd, read } = await project();
		await cli(["draft", "microblog", "release", "--release-version", "0.1.0"], {
			cwd,
		});
		expect(await read(".bartleby/drafts/0.1.0/microblog.txt")).toBe(
			`Demo 0.1.0 is out.\n\n${REPOSITORY}/releases/tag/v0.1.0\n`,
		);
	});

	it("writes a newsletter that starts with the version's summary as Markdown", async () => {
		const { cwd, read } = await project();
		await cli(
			["draft", "newsletter", "release", "--release-version", "v0.2.0"],
			{ cwd },
		);
		const text = await read(".bartleby/drafts/0.2.0/newsletter.md");
		expect(text).toMatch(/^# Demo 0\.2\.0\n/);
		expect(text).toContain(
			"\n`demo greet` says **hello**, as in the [docs](https://example.com/docs).\n",
		);
		expect(text).not.toContain("Bold");
		expect(text).toContain(`[release notes](${LINK})`);
		expect(text).not.toContain("The first release.");
	});

	it("writes a post titled after the release, unless --title sets another title", async () => {
		const { cwd, read } = await project();
		const post = ["draft", "post", "release", "--release-version", "0.2.0"];
		const result = await cli([...post, "--description", "What's new."], {
			cwd,
		});
		expect(result.stdout).toBe(
			"Wrote .bartleby/drafts/0.2.0/demo-0-2-0.md\n\nNext, write the post, then move it into your site and set draft to false to publish it.\n",
		);
		const text = await read(".bartleby/drafts/0.2.0/demo-0-2-0.md");
		expect(text).toContain('title: "Demo 0.2.0"\n');
		expect(text).toContain("\n`demo greet` says **hello**");
		expect(text).toContain(`[release notes](${LINK})`);

		await cli([...post, "--description", "D.", "--title", "Hello again"], {
			cwd,
		});
		expect(await read(".bartleby/drafts/0.2.0/hello-again.md")).toContain(
			'title: "Hello again"\n',
		);
	});

	it("links to the repository instead when it isn't on GitHub", async () => {
		const gitlab = "https://gitlab.com/me/demo";
		const { cwd, read } = await project(
			`name = "Demo"\nrepository = "${gitlab}"\n`,
		);
		const release = ["release", "--release-version", "0.2.0"];
		await cli(["draft", "microblog", ...release], { cwd });
		await cli(["draft", "newsletter", ...release], { cwd });
		await cli(["draft", "post", ...release, "--description", "D."], { cwd });

		expect(await read(".bartleby/drafts/0.2.0/microblog.txt")).toMatch(
			/\n\nhttps:\/\/gitlab\.com\/me\/demo\n$/,
		);
		for (const file of ["newsletter.md", "demo-0-2-0.md"]) {
			const text = await read(`.bartleby/drafts/0.2.0/${file}`);
			expect(text).toContain(
				`\nThe full list is in \`CHANGELOG.md\` in the [repository](${gitlab}).\n`,
			);
			expect(text).not.toContain("releases/tag");
		}
	});

	it("warns when a microblog post is over 300 characters, and still writes it", async () => {
		const { cwd, read } = await project();
		const long = "word ".repeat(60).trim();
		await writeFile(
			path.join(cwd, "CHANGELOG.md"),
			CHANGELOG.replace("`demo greet` says **hello**", long),
		);
		const result = await cli(
			["draft", "microblog", "release", "--release-version", "0.2.0"],
			{ cwd },
		);
		expect(result.code).toBe(0);
		const text = await read(".bartleby/drafts/0.2.0/microblog.txt");
		expect(text).toContain(long);
		expect(result.stderr).toBe(
			`Warning: .bartleby/drafts/0.2.0/microblog.txt is ${text.trim().length} characters, over Bluesky's limit of 300. Shorten it before you post it.\n`,
		);
	});

	it("asks in a terminal for the release, offering the newest one in the changelog", async () => {
		const { cwd, read } = await project();
		const asked: TextQuestion[] = [];
		const prompter = new FakePrompter({ "--release-version": "0.1.0" });
		const text = prompter.text.bind(prompter);
		prompter.text = async (question) => {
			asked.push(question);
			return text(question);
		};
		await cli(["draft", "newsletter", "release"], { cwd, prompter });
		const [version] = asked;
		expect(version?.initialValue).toBe("0.2.0");
		expect(version?.validate?.("0.3.0-rc.0")).toMatch(/^Type a release/);
		expect(version?.validate?.("0.3.0")).toBeUndefined();
		expect(await read(".bartleby/drafts/0.1.0/newsletter.md")).toContain(
			`${REPOSITORY}/releases/tag/v0.1.0`,
		);
	});

	it("asks for the project's name and repository, and saves them", async () => {
		const { cwd, read } = await project("");
		const prompter = new FakePrompter({
			"--name": "Demo",
			"--repository": `${REPOSITORY}.git`,
		});
		const result = await cli(
			["draft", "microblog", "release", "--release-version", "0.2.0"],
			{ cwd, prompter },
		);
		expect(result.stdout).toContain(
			"Updated bartleby.toml (saves name and repository)\n",
		);
		expect(await read("bartleby.toml")).toContain(
			`repository = "${REPOSITORY}.git"`,
		);
		expect(await read(".bartleby/drafts/0.2.0/microblog.txt")).toContain(
			`\n${LINK}\n`,
		);
	});

	it("stops before asking anything when there's no CHANGELOG.md", async () => {
		const cwd = await tempDir();
		const prompter = new FakePrompter();
		const result = await cli(["draft", "newsletter", "release"], {
			cwd,
			prompter,
		});
		expect(result.code).toBe(1);
		expect(prompter.asked).toEqual([]);
		const message = (command: string) =>
			`Could not find CHANGELOG.md: the draft lists what changed from the release's section in it.\nRun bartleby add changelog and bartleby release, then run ${command} again.`;
		expect(result.stderr).toContain(
			message("bartleby draft newsletter release"),
		);

		// Outside a terminal, it comes before the missing flags.
		const piped = await cli(["draft", "post", "release"], { cwd });
		expect(piped.stderr).toContain(message("bartleby draft post release"));
	});

	it("names every missing value at once outside a terminal", async () => {
		const { cwd } = await project("");
		const result = await cli(["draft", "post", "release"], { cwd });
		expect(result.code).toBe(2);
		expect(result.stderr).toContain(
			"Missing values for --release-version, --name, --repository, and --description:",
		);
	});

	it.each([
		{
			name: "a release candidate",
			args: ["--release-version", "0.3.0-rc.0"],
			error:
				"Could not draft an announcement for 0.3.0-rc.0: announcements are for releases, not release candidates or dev versions.\nPass a release, such as --release-version 0.3.0, after it's out.",
		},
		{
			name: "a release that isn't in the changelog",
			args: ["--release-version", "0.3.0"],
			code: 1,
			error:
				"Could not find 0.3.0 in CHANGELOG.md: the draft lists what changed from its ## 0.3.0 section.\nRun bartleby release 0.3.0 first",
		},
		{
			name: "a repository that isn't a web address",
			args: ["--release-version", "0.2.0", "--repository", "me/demo"],
			error: 'Could not use "me/demo" as the repository',
		},
	])("stops on $name, writing nothing", async ({ args, error, code = 2 }) => {
		const { cwd } = await project();
		const result = await cli(["draft", "microblog", "release", ...args], {
			cwd,
		});
		expect(result.code).toBe(code);
		expect(result.stdout).toBe("");
		expect(result.stderr).toContain(error);
	});
});

describe("bartleby draft <format> note", () => {
	it("names a microblog post after its subject", async () => {
		const { cwd, read } = await project();
		await cli(["draft", "microblog", "note", "--subject", "New icons"], {
			cwd,
		});
		expect(await read(".bartleby/drafts/new-icons-microblog.txt")).toBe(
			"New icons\n",
		);
	});

	it("asks for a newsletter's subject in a terminal, and titles it with that", async () => {
		const { cwd, read } = await project();
		const prompter = new FakePrompter({ "--subject": " New icons " });
		await cli(["draft", "newsletter", "note"], { cwd, prompter });
		expect(await read(".bartleby/drafts/new-icons-newsletter.md")).toMatch(
			/^# New icons\n/,
		);
	});
});

describe("bartleby draft <format> farewell", () => {
	it("writes a microblog post with the project's releases and a link to its repository", async () => {
		const { cwd, read } = await project();
		const result = await cli(["draft", "microblog", "farewell"], { cwd });
		expect(result).toEqual({
			code: 0,
			stdout:
				"Wrote .bartleby/drafts/farewell/microblog.txt\n\nNext, finish the post, then post it yourself.\n",
			stderr: "",
		});
		expect(await read(".bartleby/drafts/farewell/microblog.txt")).toBe(
			`I've retired Demo. It had two releases, from 0.1.0 to 0.2.0.\n\n${REPOSITORY}\n`,
		);
	});

	it("writes a newsletter and a post titled after the farewell, unless --title sets another title", async () => {
		const { cwd, read } = await project();
		await cli(["draft", "newsletter", "farewell"], { cwd });
		const newsletter = await read(".bartleby/drafts/farewell/newsletter.md");
		expect(newsletter).toMatch(/^# Retiring Demo\n/);
		expect(newsletter).toContain(`Its [repository](${REPOSITORY}) is now`);

		const post = ["draft", "post", "farewell", "--description", "Goodbye."];
		await cli(post, { cwd });
		const text = await read(".bartleby/drafts/farewell/retiring-demo.md");
		expect(text).toContain('title: "Retiring Demo"\n');
		expect(text).toContain(
			"\nI've retired Demo. It had two releases, from 0.1.0 to 0.2.0.\n",
		);

		await cli([...post, "--title", "So long"], { cwd });
		expect(await read(".bartleby/drafts/farewell/so-long.md")).toContain(
			'title: "So long"\n',
		);
	});

	it("leaves out the releases without a changelog, or with one release", async () => {
		const { cwd, read } = await project();
		await rm(path.join(cwd, "CHANGELOG.md"));
		await cli(["draft", "microblog", "farewell"], { cwd });
		expect(await read(".bartleby/drafts/farewell/microblog.txt")).toBe(
			`I've retired Demo.\n\n${REPOSITORY}\n`,
		);

		await writeFile(
			path.join(cwd, "CHANGELOG.md"),
			"# Changelog\n\n## 0.1.0 - 2026-12-01\n\n- The first release.\n",
		);
		await cli(["draft", "microblog", "farewell", "--force"], { cwd });
		expect(await read(".bartleby/drafts/farewell/microblog.txt")).toContain(
			"I've retired Demo. It had one release, 0.1.0.\n",
		);
	});
});
