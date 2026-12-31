// Renders every Markdown and YAML template with sample values. Each one must
// have a sample and match its snapshot in test/snapshots/. YAML must already
// be in Biome's format, and Markdown must pass the Markdown rules.
import { execFileSync } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { load, YAML11_SCHEMA } from "js-yaml";
import { describe, expect, it } from "vitest";
import {
	EXTENSIONS,
	FORMATS,
	type Format,
	TEMPLATES,
	type TemplateName,
} from "../src/commands/draft/draft.js";
import { LICENSES } from "../src/license.js";
import { packageRoot, templatePath } from "../src/paths.js";
import { ecosystems } from "../src/registries.js";
import { render } from "../src/templates.js";
import { markdownProblems } from "./markdown.js";

const [mit, apache] = LICENSES;

const readme = {
	name: "Bartleby",
	tagline: "A copy clerk for your projects.",
	summary:
		"Bartleby sets up new projects with the same README, styles, and favicon, so each one looks and sounds like yours from the first commit.",
	year: 2026,
	author: "Suzen Fylke",
};

/** A title full of quotes and a colon, to check the front matter stays valid YAML. */
const post = {
	title: `"Quotes" and 'apostrophes': a post's title, with a # and a \\`,
	date: "2026-12-15",
	description: 'Why npm leaves out a file named .gitignore, and the "fix".',
	tags: ["npm", "packaging"],
};

/** A changelog section, as release notes and announcements take it. */
const changes =
	"Bartleby writes release notes.\n\n### Added\n\n- `bartleby release` sets a new version.\n\n### Fixed\n\n- Icons are sharper.";

/**
 * The values draft.ts passes a draft template. Those about a release or a
 * farewell are null in other templates, and a subject is only for notes
 * outside posts.
 */
function draftValues(format: Format, template: TemplateName) {
	const release = template === "release";
	const farewell = template === "farewell";
	const project = release || farewell;
	const subject = format === "post" || project ? null : "New icons";
	let title = subject ?? "Bartleby 0.1.0";
	if (farewell) title = "Retiring Bartleby";
	if (format === "post") title = post.title;
	return {
		...post,
		template,
		title,
		subject,
		name: project ? "Bartleby" : null,
		repository: project ? "https://github.com/codesue/bartleby" : null,
		version: release ? "0.1.0" : null,
		summary: release ? "Bartleby writes release notes." : null,
		link: release
			? "https://github.com/codesue/bartleby/releases/tag/v0.1.0"
			: null,
		releases: farewell
			? { count: "three", first: "0.1.0", last: "0.3.0" }
			: null,
	};
}

/** What retire passes its templates, for a project whose final release is 0.4.1. */
const retirement = {
	name: "Bartleby",
	date: "2026-12-23",
	longDate: "December 23, 2026",
	release: "0.4.1",
	releaseLink: "https://github.com/codesue/bartleby/releases/tag/v0.4.1",
	repository: "https://github.com/codesue/bartleby",
	alternative: null,
};

interface Sample {
	template: string;
	values: Record<string, unknown>;
	/** Under test/snapshots/. */
	snapshot: string;
	/** False for a template that only loops over a list, which renders nothing without it. */
	needsValues?: false;
}

/** Sample values for each template. Some templates have a sample with a license and one without. */
const samples: Record<string, Sample> = {
	// Every template in every format it comes in, such as draft post note.
	...Object.fromEntries(
		FORMATS.flatMap((format) =>
			TEMPLATES.filter((template) => template.formats[format]).map(
				({ name }) => [
					`${format} (${name})`,
					{
						template: `draft/${format}.${EXTENSIONS[format]}.njk`,
						values: draftValues(format, name),
						snapshot: `draft/${format}-${name}.${EXTENSIONS[format]}`,
					},
				],
			),
		),
	),
	"README without a license": {
		template: "readme/README.md.njk",
		values: { ...readme, license: null },
		snapshot: "readme/README.md",
	},
	"first page of the docs": {
		template: "site/docs.md.njk",
		values: { name: readme.name, summary: readme.summary },
		snapshot: "site/docs.md",
	},
	"README with a license": {
		template: "readme/README.md.njk",
		values: { ...readme, license: mit },
		snapshot: "readme/README-licensed.md",
	},
	CHANGELOG: {
		template: "repo/CHANGELOG.md.njk",
		values: { name: "Bartleby" },
		snapshot: "repo/CHANGELOG.md",
	},
	RELEASING: {
		template: "repo/RELEASING.md.njk",
		values: { name: "Bartleby", registries: ["npm", "pypi"] },
		snapshot: "repo/RELEASING.md",
	},
	"release notes": {
		template: "release/release-notes.md.njk",
		values: {
			changes: changes,
			candidate: null,
			installs: [
				"npm install -g @codesue/bartleby@0.1.0",
				"pip install bartleby==0.1.0",
			],
		},
		snapshot: "release/release-notes.md",
	},
	"release notes with nothing to install": {
		template: "release/release-notes.md.njk",
		values: { changes: changes, candidate: null, installs: [] },
		snapshot: "release/release-notes-no-install.md",
	},
	"release notes for a candidate": {
		template: "release/release-notes.md.njk",
		values: {
			changes: changes,
			candidate: { version: "0.1.0-rc.0", release: "0.1.0" },
			installs: [],
		},
		snapshot: "release/release-notes-candidate.md",
	},
	"retirement notice": {
		template: "retire/notice.md.njk",
		values: retirement,
		snapshot: "retire/notice.md",
	},
	"retirement notice with an alternative": {
		template: "retire/notice.md.njk",
		values: {
			...retirement,
			alternative: { name: "Tangerine", url: "https://example.com/tangerine" },
		},
		snapshot: "retire/notice-alternative.md",
	},
	"retirement notice before a first release": {
		template: "retire/notice.md.njk",
		values: { ...retirement, release: null, releaseLink: null },
		snapshot: "retire/notice-unreleased.md",
	},
	"Retired section": {
		template: "retire/changelog.md.njk",
		values: retirement,
		snapshot: "retire/changelog.md",
	},
	"Retired section before a first release": {
		template: "retire/changelog.md.njk",
		values: { ...retirement, release: null },
		snapshot: "retire/changelog-unreleased.md",
	},
	".gitignore": {
		template: "repo/.gitignore.njk",
		values: {},
		snapshot: "repo/.gitignore",
		needsValues: false,
	},
	"bug report": {
		template: "repo/.github/ISSUE_TEMPLATE/bug.md.njk",
		values: {},
		snapshot: "repo/.github/ISSUE_TEMPLATE/bug.md",
	},
	idea: {
		template: "repo/.github/ISSUE_TEMPLATE/idea.md.njk",
		values: {},
		snapshot: "repo/.github/ISSUE_TEMPLATE/idea.md",
	},
	"pull request template without a license": {
		template: "repo/.github/PULL_REQUEST_TEMPLATE.md.njk",
		values: { license: null },
		snapshot: "repo/.github/PULL_REQUEST_TEMPLATE.md",
	},
	"pull request template with a license": {
		template: "repo/.github/PULL_REQUEST_TEMPLATE.md.njk",
		values: { license: mit },
		snapshot: "repo/.github/PULL_REQUEST_TEMPLATE-licensed.md",
	},
	"security policy": {
		template: "repo/.github/SECURITY.md.njk",
		values: { repository: "https://github.com/codesue/bartleby" },
		snapshot: "repo/.github/SECURITY.md",
	},
	"dependabot.yml for npm and PyPI": {
		template: "repo/.github/dependabot.yml.njk",
		values: { ecosystems: ecosystems(["npm", "pypi"]) },
		snapshot: "repo/.github/dependabot.yml",
		needsValues: false,
	},
	"dependabot.yml for no registry": {
		template: "repo/.github/dependabot.yml.njk",
		values: { ecosystems: ecosystems([]) },
		snapshot: "repo/.github/dependabot-none.yml",
		needsValues: false,
	},
	"publish workflow for npm": {
		template: "repo/.github/workflows/publish.yml.njk",
		values: { registries: ["npm"] },
		snapshot: "repo/.github/workflows/publish-npm.yml",
	},
	"publish workflow for PyPI": {
		template: "repo/.github/workflows/publish.yml.njk",
		values: { registries: ["pypi"] },
		snapshot: "repo/.github/workflows/publish-pypi.yml",
	},
	"publish workflow for npm and PyPI": {
		template: "repo/.github/workflows/publish.yml.njk",
		values: { registries: ["npm", "pypi"] },
		snapshot: "repo/.github/workflows/publish.yml",
	},
	"project page": {
		template: "site/index.md.njk",
		values: { name: readme.name, summary: readme.summary },
		snapshot: "site/index.md",
	},
	"Pages workflow": {
		template: "site/.github/workflows/pages.yml.njk",
		values: { bartlebyRange: "^0.1.0" },
		snapshot: "site/.github/workflows/pages.yml",
	},
	"next steps": {
		template: "steps/next-steps.md.njk",
		values: {
			title: "Next steps for 0.1.0",
			command: "bartleby release",
			steps: [
				{
					text: "Next, run:",
					list: null,
					markdown: null,
					commands: ["git add package.json", "git push"],
					link: null,
				},
				{
					text: "Change these in the repository's Settings:",
					list: ["Under Pages, set Source to GitHub Actions."],
					markdown: null,
					commands: null,
					link: null,
				},
				{
					text: "Add a Docs section to site/index.md:",
					list: null,
					markdown: ["## Docs", "", "- [Getting started](../docs/index.md)"],
					commands: null,
					link: null,
				},
				{
					text: "Archive the project on PyPI, in its settings:",
					list: null,
					markdown: null,
					commands: null,
					link: "https://pypi.org/manage/project/bartleby/settings/",
				},
				{
					text: "To see what's left, run bartleby check.",
					list: null,
					markdown: null,
					commands: null,
					link: null,
				},
			],
		},
		snapshot: "steps/next-steps.md",
	},
	"MIT license": {
		template: mit?.template ?? "",
		values: { year: 2026, author: "Suzen Fylke" },
		snapshot: "license/MIT",
	},
	"Apache license": {
		template: apache?.template ?? "",
		values: {},
		snapshot: "license/Apache-2.0",
	},
};

/**
 * Every template but the HTML ones, which are checked through the pages built
 * from them: see the build site tests, which also run html-validate.
 */
async function templates(): Promise<string[]> {
	const entries = await readdir(templatePath(), { recursive: true });
	return entries
		.map((entry) => entry.split("\\").join("/"))
		.filter((entry) => entry.endsWith(".njk") && !entry.endsWith(".html.njk"))
		.sort();
}

const output = ({ template }: Sample) => path.basename(template, ".njk");
const isMarkdown = (sample: Sample) => output(sample).endsWith(".md");
const isYaml = (sample: Sample) => /\.ya?ml$/.test(output(sample));
const needsValues = (sample: Sample) =>
	sample.needsValues !== false &&
	Object.keys(sample.values).some((key) => key !== "license");

/** The text as Biome would format it, using the repository's biome.json. */
function biomeFormat(name: string, text: string): string {
	const biome = path.join(packageRoot, "node_modules/@biomejs/biome/bin/biome");
	return execFileSync(
		process.execPath,
		[biome, "format", `--stdin-file-path=${name}`],
		{ cwd: packageRoot, input: text, encoding: "utf8" },
	);
}

describe("a post's front matter", () => {
	it("has exactly title, date, description, tags, and draft, with a real date and draft: true", async () => {
		const text = await render("draft/post.md.njk", draftValues("post", "note"));
		const yaml = /^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? "";
		// Astro reads front matter with js-yaml 4, whose default is YAML 1.1,
		// where an unquoted 2026-12-15 is a date.
		const data = load(yaml, { schema: YAML11_SCHEMA }) as Record<
			string,
			unknown
		>;
		expect(Object.keys(data).sort()).toEqual(
			["date", "description", "draft", "tags", "title"].sort(),
		);
		expect(data).toMatchObject({
			title: post.title,
			description: post.description,
			tags: post.tags,
			draft: true,
		});
		expect(data.date).toBeInstanceOf(Date);
		expect((data.date as Date).toISOString()).toBe("2026-12-15T00:00:00.000Z");
	});
});

describe("templates", () => {
	it("each have sample values", async () => {
		const sampled = new Set(Object.values(samples).map((s) => s.template));
		expect(await templates()).toEqual([...sampled].sort());
	});

	// Each sample gets only the checks that apply to its kind of file.
	describe.each(Object.entries(samples))("%s", (_name, sample) => {
		const rendered = () => render(sample.template, { ...sample.values });

		it("matches its snapshot", async () => {
			await expect(await rendered()).toMatchFileSnapshot(
				path.join("snapshots", sample.snapshot),
			);
		});

		if (isYaml(sample))
			it("is already in Biome's format", async () => {
				const text = await rendered();
				expect(biomeFormat(output(sample), text)).toBe(text);
			});

		if (isMarkdown(sample))
			it("passes the Markdown rules", async () => {
				expect(
					await markdownProblems(sample.template, await rendered()),
				).toEqual([]);
			});

		if (needsValues(sample))
			it("fails when a value is missing", async () => {
				// A test such as "npm" in registries fails with its own message.
				await expect(render(sample.template, {})).rejects.toThrow(
					/undefined|"in" operator/,
				);
			});
	});
});
