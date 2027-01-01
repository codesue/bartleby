// Checks that the samples under Start to finish, on Bartleby's page, match what
// the commands print and write.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageRoot } from "../../src/paths.js";
import { cli, tempDir } from "../helpers.js";
import { read, write } from "../project.js";

const page = await readFile(path.join(packageRoot, "site/index.md"), "utf8");

/** The text that people see in some of the page's HTML. */
function shown(html = ""): string {
	return html
		.replace(/<[^>]+>/g, "")
		.replaceAll("&lt;", "<")
		.replaceAll("&gt;", ">")
		.replaceAll("&amp;", "&");
}

const samples = page.matchAll(/<pre class="sample"[^>]*>(.*?)<\/pre>/gs);
const [draft, release, check] = [...samples].map(([, html]) => shown(html));
const notice = shown(/<p class="notice">(.*?)<\/p>/s.exec(page)?.[1]);

/** Runs a command in Lantern, the project in the samples, and returns what a terminal shows. */
async function terminal(cwd: string, command: string): Promise<string> {
	const { stdout, stderr } = await cli(command.split(" "), { cwd });
	return `$ bartleby ${command}\n${stdout}${stderr}`;
}

async function lantern(): Promise<string> {
	const cwd = await tempDir();
	const flags = {
		add: "readme,changelog,github,site,docs",
		name: "Lantern",
		tagline: "A quiet reader for your RSS feeds.",
		author: "Suzen Fylke",
		"author-website": "https://suzenfylke.com",
		repository: "https://github.com/codesue/demo",
		"site-url": "https://codesue.github.io/demo/",
		initial: "L",
		accent: "teal",
		registries: "none",
	};
	const args = Object.entries(flags).flatMap(([k, v]) => [`--${k}`, v]);
	expect((await cli(["init", ...args], { cwd })).code).toBe(0);
	return cwd;
}

describe("the samples on Bartleby's page", () => {
	it("show the draft that draft writes", async () => {
		const cwd = await lantern();
		const flags = {
			title: "Why Lantern has no unread count",
			description: "A reader that doesn't nag.",
			tags: "rss,design",
			date: "2026-12-31",
		};
		const args = Object.entries(flags).flatMap(([k, v]) => [`--${k}`, v]);
		await cli(["draft", "post", "note", ...args], { cwd });
		const file = shown(/<p class="sample-file">(.*?)<\/p>/.exec(page)?.[1]);
		expect((await read(cwd, file)).trim()).toBe(draft);
	});

	it("show the start of what release prints", async () => {
		const cwd = await lantern();
		execFileSync("git", ["init", "-q", "-b", "main"], { cwd });
		const changelog = await read(cwd, "CHANGELOG.md");
		await write(cwd, {
			"CHANGELOG.md": `${changelog}\n- Follow a feed by its address.\n`,
			// The first draft wrote this one.
			".bartleby/.gitignore": "*\n",
		});
		const printed = await terminal(cwd, "release 0.2.0");
		expect(printed.slice(0, release?.length)).toBe(release);
	});

	it("show what check prints", async () => {
		const cwd = await lantern();
		const example = "```sh\nlantern\n```";
		const fill = (text: string) =>
			text
				.replace(/^<!-- Describe .*$/m, "It shows your feeds as one calm list.")
				.replace(/(## (?:Install|Usage).*\n\n)<!--.*-->/g, `$1${example}`);
		await write(cwd, {
			"README.md": fill(await read(cwd, "README.md")),
			"docs/index.md": fill(await read(cwd, "docs/index.md")),
			".github/SECURITY.md": "# Security\n\nReport it in private.\n",
			"site/index.md": [
				"# Lantern\n\nLantern shows the feeds you follow as one calm list.",
				`## Install\n\n${example}`,
				`## Usage\n\n${example}`,
				"## Docs\n\n- [Follow a feed](../docs/feeds.md): Add one by its address.\n",
			].join("\n\n"),
		});
		expect((await terminal(cwd, "check")).trim()).toBe(check);
	});

	it("show the notice that retire adds", async () => {
		const cwd = await lantern();
		const changelog = await read(cwd, "CHANGELOG.md");
		await write(cwd, {
			"CHANGELOG.md": `${changelog}\n## 0.2.0 - 2027-01-05\n\n- Follow a feed by its address.\n`,
		});
		await cli(["retire", "--date", "2028-03-02"], { cwd });
		const retired = await read(cwd, "site/index.md");
		const aside = /<aside[^>]*>(.*?)<\/aside>/s.exec(retired)?.[1];
		expect(shown(aside).trim().replace(/\s+/g, " ")).toBe(notice);
	});
});
