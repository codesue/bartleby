// The files Bartleby writes from a project's settings, each planned from the
// values it needs. new, init, and the add commands plan the ones they write.
// left-behind.ts plans them all, to find the ones that still have an old value.
import path from "node:path";
import { CHANGELOG_FILE } from "../changelog.js";
import { type ProjectConfig, textSetting } from "../config.js";
import type { Context } from "../context.js";
import { PAGE_FILE, README_FILE } from "../files.js";
import { repositoryPage } from "../github.js";
import { drawIcon, loadCharter } from "../icon.js";
import { keepYear, type License } from "../license.js";
import type { Plan } from "../plan.js";
import { ecosystems, type Registry } from "../registries.js";
import {
	drawSocialPreview,
	SOCIAL_PREVIEW,
	type SocialPreviewText,
	shownAddress,
} from "../social-preview.js";
import { render } from "../templates.js";
import { darkColors } from "../tokens.js";
import { keepActionVersions, PUBLISH_WORKFLOW } from "../workflows.js";
import type { DocsValues } from "./add/docs.js";
import type { IconValues } from "./add/icon.js";
import type { ReadmeValues } from "./add/readme.js";
import type { SocialPreview } from "./add/social-preview.js";

/** The checklist for a release, which `add changelog` writes. */
export const RELEASING_FILE = "RELEASING.md";

/** The files `add github` writes, in .github/. */
export const GITHUB_FILES = [
	"ISSUE_TEMPLATE/bug.md",
	"ISSUE_TEMPLATE/idea.md",
	"PULL_REQUEST_TEMPLATE.md",
	"dependabot.yml",
];

/** The icons `add icon` writes. */
export const ICON_FILES = {
	svg: "favicon.svg",
	png: "favicon.png",
	appleTouch: "apple-touch-icon.png",
} as const;

/** Where the docs go in a project that hasn't saved docs_directory. */
const DOCS_DIRECTORY = "docs";

/** Plans README.md, ending with a License section if the project has one, else Copyright. */
export async function planReadme(
	plan: Plan,
	root: string,
	values: ReadmeValues,
	license: License | undefined,
	ctx: Context,
): Promise<Plan> {
	const contents = await render("readme/README.md.njk", {
		...values,
		license: license ?? null,
		year: ctx.now.getFullYear(),
	});
	return plan.write(path.join(root, README_FILE), contents, keepYear);
}

/**
 * Plans CHANGELOG.md in Keep a Changelog format, starting with an Unreleased
 * section, and RELEASING.md, the checklist for a release. RELEASING.md says
 * how to try a candidate from each of `registries`.
 */
export async function planChangelog(
	plan: Plan,
	root: string,
	name: string,
	registries: Registry[],
): Promise<Plan> {
	return plan
		.write(
			path.join(root, CHANGELOG_FILE),
			await render("repo/CHANGELOG.md.njk", { name }),
		)
		.write(
			path.join(root, RELEASING_FILE),
			await render("repo/RELEASING.md.njk", { name, registries }),
		);
}

/**
 * Plans the issue templates, the pull request template, and dependabot.yml
 * in `root`/.github, and the workflow that publishes to `registries`, if
 * there are any.
 */
export async function planGithub(
	plan: Plan,
	root: string,
	registries: Registry[],
	license: License | undefined,
): Promise<Plan> {
	const github = path.join(root, ".github");
	const values = {
		license: license ?? null,
		ecosystems: ecosystems(registries),
	};
	for (const file of GITHUB_FILES)
		plan.write(
			path.join(github, file),
			await render(`repo/.github/${file}.njk`, values),
		);
	if (registries.length > 0)
		plan.write(
			path.join(root, PUBLISH_WORKFLOW),
			await render(`repo/${PUBLISH_WORKFLOW}.njk`, { registries }),
			keepActionVersions,
		);
	return plan;
}

/**
 * Plans site/index.md, which starts with the name and summary. Only a page for
 * a repository on GitHub links to its code and issues.
 */
export async function planPage(
	plan: Plan,
	root: string,
	values: { name: string; summary: string; repository: string },
): Promise<Plan> {
	const { name, summary, repository } = values;
	const github = repositoryPage(repository) ?? null;
	return plan.write(
		path.join(root, PAGE_FILE),
		await render("site/index.md.njk", { name, summary, github }),
	);
}

/** Where the project's docs are, or where they'd go. */
export function docsDirectory(config: ProjectConfig): string {
	return textSetting(config, "docs_directory") ?? DOCS_DIRECTORY;
}

/** The first page of the docs, in the project in `root`. */
export function firstDocsPage(root: string, directory: string): string {
	return path.resolve(root, directory, "index.md");
}

/** Plans the first page of the docs. */
export async function planDocs(
	plan: Plan,
	root: string,
	{ directory, name, summary }: DocsValues,
): Promise<Plan> {
	const page = await render("site/docs.md.njk", { name, summary });
	return plan.write(firstDocsPage(root, directory), page);
}

/** Plans the three favicon files in `directory`. */
export function planIcon(
	plan: Plan,
	directory: string,
	{ initial, accent, font }: IconValues,
): Plan {
	const icon = drawIcon(font, initial, accent.fill);
	return plan
		.write(path.join(directory, ICON_FILES.svg), icon.svg)
		.write(path.join(directory, ICON_FILES.png), icon.faviconPng)
		.write(path.join(directory, ICON_FILES.appleTouch), icon.appleTouchPng);
}

/** The text on the social preview. */
export function previewText(preview: SocialPreview): SocialPreviewText {
	const { name, tagline, siteUrl } = preview;
	return { name, tagline, address: shownAddress(siteUrl) };
}

/** Plans social-preview.png in `directory`. */
export async function planSocialPreview(
	plan: Plan,
	directory: string,
	preview: SocialPreview,
): Promise<Plan> {
	const colors = await darkColors();
	// A custom accent's links use ink on the page, so they do here too.
	const link = colors.links.get(preview.accent.setting) ?? colors.ink;
	const png = drawSocialPreview(await loadCharter(), previewText(preview), {
		...colors,
		link,
	});
	return plan.write(path.join(directory, SOCIAL_PREVIEW.file), png);
}
