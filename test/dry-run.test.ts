// Runs every command that writes, first with --dry-run, then for real.
// The dry run must change nothing, list exactly the files the real run writes,
// and leave out the next steps.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, snapshotTree, tempDir } from "./helpers.js";

interface Case {
	args: string[];
	/** Files to create before running, to cover skips and replacements. */
	existing?: Record<string, string>;
	/** The exit code of both runs, if it isn't 0. */
	code?: number;
}

const readme = [
	"add",
	"readme",
	"--name",
	"Demo",
	"--tagline",
	"Does a thing.",
	"--summary",
	"It does the thing for you.",
	"--author",
	"Suzen Fylke",
];

const github = [
	"add",
	"github",
	"--repository",
	"https://github.com/codesue/demo",
];

const post = [
	"draft",
	"post",
	"note",
	"--title",
	"Hello, World",
	"--description",
	"A first post.",
];

/** A project at 0.1.0-dev.0 with something under Unreleased. */
const releasable = {
	"package.json": '{\n\t"name": "demo",\n\t"version": "0.1.0-dev.0"\n}\n',
	"CHANGELOG.md":
		"# Changelog\n\n## Unreleased\n\n- A thing.\n\n## 0.0.1 - 2026-01-02\n\n- Old.\n",
};

/** A project that has released 0.1.0. */
const released = {
	"bartleby.toml": 'name = "Demo"\nversion = "0.1.0"\n',
	"CHANGELOG.md":
		"# Changelog\n\n## Unreleased\n\n## 0.1.0 - 2026-12-15\n\n- A thing.\n",
};

const commands: Record<string, Case> = {
	"add styles": { args: ["add", "styles"] },
	"add readme": { args: readme },
	"add readme with changed settings": {
		args: readme,
		code: 1,
		existing: {
			"README.md": "# Mine\n",
			"bartleby.toml": 'name = "Old"\n',
		},
	},
	"add readme --force with changed settings": {
		args: [...readme, "--force"],
		existing: {
			"README.md": "# Mine\n",
			"bartleby.toml": 'name = "Old"\n',
		},
	},
	"add icon": { args: ["add", "icon", "--initial", "B", "--accent", "blue"] },
	"add social-preview, saving the project's settings": {
		args: [
			"add",
			"social-preview",
			"--name",
			"Demo",
			"--tagline",
			"Does a thing.",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--accent",
			"teal",
		],
	},
	"add changelog": { args: ["add", "changelog", "--name", "Demo"] },
	"add github": { args: [...github, "--registries", "npm,pypi"] },
	"add github with detected registries over an edited file": {
		args: github,
		existing: {
			"package.json": "{}",
			".github/dependabot.yml": "version: 2\n",
			"bartleby.toml": 'name = "Demo"\n',
		},
	},
	"add site": {
		args: [
			"add",
			"site",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--initial",
			"D",
			"--accent",
			"teal",
		],
	},
	"add site over an edited page, with a .gitignore": {
		args: [
			"add",
			"site",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--initial",
			"D",
			"--accent",
			"teal",
		],
		existing: {
			"site/index.md": "# Mine\n",
			".gitignore": "node_modules/\n",
		},
	},
	"add docs, with a project page": {
		args: ["add", "docs"],
		existing: {
			"bartleby.toml": 'name = "Demo"\nsummary = "It does the thing."\n',
			"site/index.md": "# Demo\n",
		},
	},
	"build site": {
		args: ["build", "site"],
		existing: {
			"bartleby.toml":
				'name = "Demo"\ntagline = "Does a thing."\nsummary = "It does the thing for you."\nauthor = "Suzen Fylke"\nauthor_website = "https://suzenfylke.com"\nrepository = "https://github.com/codesue/demo"\nsite_url = "https://suzenfylke.com/demo/"\ninitial = "D"\naccent = "teal"\n',
			"site/index.md": "# Demo\n\n## Install\n\nnpm install demo\n",
			"site/demo.js": "// A demo.\n",
			"_site/index.html": "<p>Edited.</p>\n",
		},
	},
	init: {
		args: [
			"init",
			"--add",
			"readme,changelog,github,site,docs",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--initial",
			"D",
			"--accent",
			"plum",
			"--license",
			"MIT",
		],
		existing: {
			"README.md": "# Mine\n",
			"package.json": '{ "name": "demo" }',
			".gitignore": "node_modules/\n",
		},
	},
	"init, adding only a changelog": {
		args: ["init", "--add", "changelog", "--name", "Demo"],
	},
	new: {
		args: [
			"new",
			"demo",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--initial",
			"D",
			"--accent",
			"plum",
			"--license",
			"MIT",
		],
	},
	"draft post": { args: post },
	"draft post --out": { args: [...post, "--out", "blog/posts"] },
	release: { args: ["release", "0.1.0"], existing: releasable },
	"release of a candidate over edited release notes": {
		args: ["release", "0.1.0-rc.0"],
		existing: {
			...releasable,
			".bartleby/.gitignore": "*\n",
			".bartleby/drafts/0.1.0-rc.0/release-notes.md": "Mine.\n",
		},
	},
	"release over the steps from an earlier run": {
		args: ["release", "0.1.0"],
		existing: {
			...releasable,
			".bartleby/drafts/0.1.0/next-steps.md": "Old.\n",
		},
	},
	"release of a dev version": {
		args: ["release", "0.2.0-dev.0"],
		existing: released,
	},
	"update over an old workflow and an edited file": {
		args: ["update"],
		existing: {
			"RELEASING.md": "# Mine\n",
			".github/workflows/pages.yml":
				"      - run: npx --yes @codesue/bartleby@^0.1.0 build site\n",
		},
	},
	"draft microblog release, saving the repository": {
		args: [
			"draft",
			"microblog",
			"release",
			"--release-version",
			"0.1.0",
			"--repository",
			"https://github.com/me/demo",
		],
		existing: released,
	},
	"draft newsletter note": {
		args: ["draft", "newsletter", "note", "--subject", "New icons"],
	},
	"draft newsletter note --out": {
		args: [
			"draft",
			"newsletter",
			"note",
			"--subject",
			"New icons",
			"--out",
			"letters",
		],
	},
	"draft post release, in the release's directory": {
		args: [
			"draft",
			"post",
			"release",
			"--release-version",
			"0.1.0",
			"--repository",
			"https://github.com/me/demo",
			"--description",
			"What's new.",
		],
		existing: released,
	},
	retire: {
		args: [
			"retire",
			"--repository",
			"https://github.com/me/demo",
			"--date",
			"2026-12-23",
		],
		existing: {
			...released,
			"README.md": "# Demo\n\nDoes a thing.\n",
			"site/index.md": "# Demo\n\nIt does the thing.\n",
		},
	},
	"draft microblog farewell": {
		args: [
			"draft",
			"microblog",
			"farewell",
			"--repository",
			"https://github.com/me/demo",
		],
		existing: released,
	},
	"new in the current, empty directory": {
		args: [
			"new",
			".",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--site-url",
			"https://suzenfylke.com/demo/",
			"--initial",
			"D",
			"--accent",
			"plum",
		],
	},
};

const listed = (stdout: string, pattern: RegExp) =>
	stdout
		.trim()
		.split("\n")
		.flatMap((line) => line.match(pattern)?.slice(1, 2) ?? [])
		.sort();

describe.each(Object.entries(commands))(
	"bartleby %s",
	(_name, { args, existing = {}, code = 0 }) => {
		it("changes nothing with --dry-run, and lists what the real run writes", async () => {
			const dir = await tempDir();
			for (const [file, contents] of Object.entries(existing)) {
				await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
				await writeFile(path.join(dir, file), contents);
			}

			const before = await snapshotTree(dir);
			const dry = await cli([...args, "--dry-run"], { cwd: dir });
			expect(dry.code).toBe(code);
			expect(dry.stdout).not.toContain("Next");
			expect(await snapshotTree(dir)).toEqual(before);

			const real = await cli(args, { cwd: dir });
			expect(real.code).toBe(code);
			const after = await snapshotTree(dir);
			const changed = [...after.keys()]
				.filter((file) => after.get(file) !== before.get(file))
				.sort();

			expect(
				listed(dry.stdout, /^Would (?:write|replace|update) (\S+)/),
			).toEqual(changed);
			expect(listed(real.stdout, /^(?:Wrote|Replaced|Updated) (\S+)/)).toEqual(
				changed,
			);
		});
	},
);
