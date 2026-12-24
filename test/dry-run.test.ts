// Runs every command that writes, first with --dry-run, then for real.
// The dry run must change nothing and list exactly the files the real run writes.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, snapshotTree, tempDir } from "./helpers.js";

interface Case {
	args: string[];
	/** Files to create before running, to cover skips and replacements. */
	existing?: Record<string, string>;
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
	"add styles --out": { args: ["add", "styles", "--out", "public"] },
	"add styles over an edited copy": {
		args: ["add", "styles"],
		existing: { "styles/bartleby.css": "/* edited */" },
	},
	"add styles --force over an edited copy": {
		args: ["add", "styles", "--force"],
		existing: { "styles/bartleby.css": "/* edited */" },
	},
	"add readme": { args: readme },
	"add readme with changed settings": {
		args: readme,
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
	"add icon --out": {
		args: [
			"add",
			"icon",
			"--initial",
			"B",
			"--accent",
			"#8db872",
			"--out",
			"public",
		],
	},
	"add icon over an edited favicon": {
		args: ["add", "icon", "--initial", "B", "--accent", "blue"],
		existing: {
			"icons/favicon.svg": "<svg/>",
			"bartleby.toml": 'initial = "C"\n',
		},
	},
	"add icon --force over an edited favicon": {
		args: ["add", "icon", "--initial", "B", "--accent", "blue", "--force"],
		existing: { "icons/favicon.svg": "<svg/>" },
	},
	"add changelog": { args: ["add", "changelog", "--name", "Demo"] },
	"add changelog over an edited changelog": {
		args: ["add", "changelog", "--name", "Demo"],
		existing: { "CHANGELOG.md": "# Changelog\n\n- Mine.\n" },
	},
	"add github": { args: [...github, "--registries", "npm,pypi"] },
	"add github with detected registries over an edited file": {
		args: github,
		existing: {
			"package.json": "{}",
			".github/dependabot.yml": "version: 2\n",
			"bartleby.toml": 'name = "Demo"\n',
		},
	},
	"add github --force over an edited file": {
		args: [...github, "--registries", "none", "--force"],
		existing: { ".github/dependabot.yml": "version: 2\n" },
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
			"--page-url",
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
			"--page-url",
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
	"build site": {
		args: ["build", "site"],
		existing: {
			"bartleby.toml":
				'name = "Demo"\ntagline = "Does a thing."\nsummary = "It does the thing for you."\nauthor = "Suzen Fylke"\nauthor_website = "https://suzenfylke.com"\nrepository = "https://github.com/codesue/demo"\npage_url = "https://suzenfylke.com/demo/"\ninitial = "D"\naccent = "teal"\n',
			"site/index.md": "# Demo\n\n## Install\n\nnpm install demo\n",
			"site/demo.js": "// A demo.\n",
			"_site/index.html": "<p>Edited.</p>\n",
		},
	},
	init: {
		args: [
			"init",
			"--add",
			"readme,changelog,github,site",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--page-url",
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
	"init --force over edited files": {
		args: ["init", "--add", "changelog", "--name", "Demo", "--force"],
		existing: { "CHANGELOG.md": "# Changelog\n\n- Mine.\n" },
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
			"--page-url",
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
	"draft post over an edited post": {
		args: ["draft", "post", "essay", ...post.slice(3)],
		existing: {
			".bartleby/.gitignore": "*\n",
			".bartleby/drafts/hello-world.md": "Mine.\n",
		},
	},
	"draft post --force over an edited post": {
		args: [...post, "--force"],
		existing: {
			".bartleby/.gitignore": "*\n",
			".bartleby/drafts/hello-world.md": "Mine.\n",
		},
	},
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
	"update --force over an edited file": {
		args: ["update", "--force"],
		existing: { "RELEASING.md": "# Mine\n" },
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
	"draft post release, in the release's folder": {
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
	"new in the current, empty folder": {
		args: [
			"new",
			".",
			...readme.slice(2),
			"--author-website",
			"https://suzenfylke.com",
			"--repository",
			"https://github.com/codesue/demo",
			"--page-url",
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
	(_name, { args, existing = {} }) => {
		it("changes nothing with --dry-run, and lists what the real run writes", async () => {
			const dir = await tempDir();
			for (const [file, contents] of Object.entries(existing)) {
				await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
				await writeFile(path.join(dir, file), contents);
			}

			const before = await snapshotTree(dir);
			const dry = await cli([...args, "--dry-run"], { cwd: dir });
			expect(dry.code).toBe(0);
			expect(await snapshotTree(dir)).toEqual(before);

			const real = await cli(args, { cwd: dir });
			expect(real.code).toBe(0);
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
