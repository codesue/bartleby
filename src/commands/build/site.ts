import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Font } from "opentype.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type TextSetting,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { readIfExists } from "../../files.js";
import { SITE_FOLDER } from "../../gitignore.js";
import {
	authorWebsiteValue,
	githubRepository,
	pageUrlValue,
	repositoryValue,
	textValue,
} from "../../inputs.js";
import { contrastFixes, errors, questions, warnings } from "../../messages.js";
import { packageVersion } from "../../paths.js";
import { Plan, runPlan, type WriteOptions } from "../../plan.js";
import { SettingsOnlyPrompter } from "../../prompter.js";
import { formatVersion, parseVersion } from "../../semver.js";
import { type Page, parsePage } from "../../site.js";
import {
	drawSocialPreview,
	missingCharacters,
	SOCIAL_PREVIEW,
	type SocialPreviewText,
	shownAddress,
} from "../../social-preview.js";
import { renderHtml } from "../../templates.js";
import { darkColors } from "../../tokens.js";
import { projectVersion } from "../../versions.js";
import { iconValues, planIcon, warnLowContrast } from "../add/icon.js";
import { planStyles } from "../add/styles.js";
import { releaseLink } from "../draft/inputs.js";

/** The page you edit, and the folder its files sit in. */
const SOURCE = "site";
const PAGE = "index.md";

/** The page you edit, relative to the project's folder. */
export const PAGE_FILE = `${SOURCE}/${PAGE}`;

/** site/index.md, or an error that says how to write it. */
async function readPage(root: string): Promise<string> {
	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	if (page === undefined) throw errors.noSitePage(PAGE_FILE);
	return page;
}

/** Every file in site/ apart from index.md, as paths relative to site/. */
async function otherFiles(root: string): Promise<string[]> {
	const folder = path.join(root, SOURCE);
	const entries = await readdir(folder, {
		recursive: true,
		withFileTypes: true,
	});
	return entries
		.filter((entry) => entry.isFile())
		.map((entry) =>
			path.relative(folder, path.join(entry.parentPath, entry.name)),
		)
		.filter((file) => file !== PAGE)
		.sort();
}

/**
 * The settings the page uses: the tagline, the author and their website for
 * the byline, the repository, the page's address, and the icon's initial and
 * accent. Each comes from bartleby.toml, or else from the context's prompter.
 * The question about the initial offers the first letter of `title`, the
 * page's # heading.
 */
export async function pageSettings(
	config: ProjectConfig,
	title: string,
	ctx: Context,
) {
	const saved = (key: TextSetting) => textSetting(config, key);
	const tagline = await textValue(
		"tagline",
		undefined,
		saved("tagline"),
		{ message: questions.tagline, placeholder: questions.taglineHint },
		ctx,
	);
	const author = await textValue(
		"author",
		undefined,
		saved("author"),
		{ message: questions.author },
		ctx,
	);
	const authorWebsite = await authorWebsiteValue(undefined, config, ctx);
	const repository = await repositoryValue(undefined, config, ctx);
	const pageUrl = await pageUrlValue(undefined, config, ctx, repository);
	const icon = await iconValues(undefined, undefined, config, title, ctx);
	return { tagline, author, authorWebsite, repository, pageUrl, icon };
}

/**
 * The version's release on GitHub, which the footer links to. Null for a dev
 * version or candidate, which has no GitHub release, and for a repository
 * that isn't on GitHub.
 */
function releasePage(repository: string, version: string): string | null {
	const parsed = parseVersion(version);
	if (parsed?.stage !== "release") return null;
	const github = githubRepository(repository);
	if (!github) return null;
	return releaseLink(
		`https://github.com/${github.owner}/${github.repo}`,
		formatVersion(parsed),
	);
}

/** The page's intro, split so its first text joins the title and tagline. */
function introParts(page: Page) {
	const [first, ...rest] = page.intro;
	if (first && !first.wide) return { lead: first.html, rest };
	return { lead: undefined, rest: page.intro };
}

/**
 * Plans the social preview in `folder`, warning first about any characters
 * Charter doesn't have, which are left out.
 */
async function planSocialPreview(
	plan: Plan,
	folder: string,
	text: SocialPreviewText,
	link: { accent: string; named: boolean },
	charter: Font,
	ctx: Context,
): Promise<Plan> {
	const missing = missingCharacters(charter, [
		text.name,
		text.tagline,
		text.address,
	]);
	if (missing.length > 0)
		ctx.stderr.write(
			`${warnings.charactersLeftOut(SOCIAL_PREVIEW.file, missing)}\n`,
		);

	// A custom accent's links use ink on the page, so they do here too.
	const colors = await darkColors();
	let linkColor = colors.ink;
	if (link.named) linkColor = colors.links.get(link.accent) ?? colors.ink;
	const png = drawSocialPreview(charter, text, { ...colors, link: linkColor });
	return plan.write(path.join(folder, SOCIAL_PREVIEW.file), png);
}

/**
 * Builds the project page into _site/: index.html from site/index.md, with
 * bartleby.css, fonts.css, the fonts, the favicons, and the social preview,
 * and a copy of every other file in site/. Replaces files in _site/ without
 * asking, because nobody edits them.
 */
export async function buildSite(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const source = await readPage(root);
	const page = parsePage(source);
	if (!page) throw errors.noSiteTitle(PAGE_FILE);
	// Never ask, so the Pages workflow can't stall on a question.
	const prompter = new SettingsOnlyPrompter((setting) =>
		errors.missingSetting(CONFIG_FILE, setting),
	);
	const values = await pageSettings(config, page.title, { ...ctx, prompter });

	const version = await projectVersion(root, config);
	const { accent } = values.icon;
	const named = !accent.setting.startsWith("#");
	const html = await renderHtml("site/index.html.njk", {
		page,
		...introParts(page),
		tagline: values.tagline,
		url: values.pageUrl,
		socialPreview: {
			url: new URL(SOCIAL_PREVIEW.file, values.pageUrl).href,
			width: SOCIAL_PREVIEW.width,
			height: SOCIAL_PREVIEW.height,
			alt: `${page.title}: ${values.tagline}`,
		},
		author: values.author,
		authorWebsite: values.authorWebsite,
		accentName: named ? accent.setting : null,
		accentFill: named ? null : accent.fill,
		version: version ?? null,
		releaseLink: version ? releasePage(values.repository, version) : null,
		bartlebyVersion: packageVersion(),
	});

	const out = path.join(root, SITE_FOLDER);
	const plan = new Plan(root).write(path.join(out, "index.html"), html);
	await planStyles(plan, out);
	warnLowContrast(accent, contrastFixes.rebuild(CONFIG_FILE), ctx);
	planIcon(plan, out, values.icon);
	await planSocialPreview(
		plan,
		out,
		{
			name: page.title,
			tagline: values.tagline,
			address: shownAddress(values.pageUrl),
		},
		{ accent: accent.setting, named },
		values.icon.font,
		ctx,
	);

	const written = new Set(plan.files.map((file) => file.path));
	for (const file of await otherFiles(root)) {
		const target = path.join(out, file);
		const shown = file.split(path.sep).join("/");
		if (written.has(target))
			throw errors.siteFileClash(`${SOURCE}/${shown}`, shown, SITE_FOLDER);
		plan.write(target, await readFile(path.join(root, SOURCE, file)));
	}

	return runPlan(plan, { dryRun: options.dryRun, force: true }, ctx);
}
