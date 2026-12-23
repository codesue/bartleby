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
import { authorWebsiteValue, textValue, urlValue } from "../../inputs.js";
import { errors, questions, warnings } from "../../messages.js";
import { packageVersion } from "../../paths.js";
import { Plan, runPlan, type WriteOptions } from "../../plan.js";
import type {
	MultiselectQuestion,
	Prompter,
	SelectQuestion,
	TextQuestion,
} from "../../prompter.js";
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
import { iconValues, planIcon } from "../add/icon.js";
import { planStyles } from "../add/styles.js";

/** The page you edit, and the folder its files sit in. */
const SOURCE = "site";
const PAGE = "index.md";

/**
 * Never asks: a setting that isn't in bartleby.toml is an error naming it,
 * so the Pages workflow can't stall on a question.
 */
class SettingsOnly implements Prompter {
	readonly interactive = false;

	private missing(question: { flag: string; setting?: string }): never {
		// build site only asks for values a setting can hold, so this is a bug if reached.
		if (question.setting === undefined)
			throw new Error(
				`build site asked for ${question.flag}, which no setting holds.`,
			);
		throw errors.missingSetting(CONFIG_FILE, question.setting);
	}

	async text(question: TextQuestion): Promise<string> {
		return this.missing(question);
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		return this.missing(question);
	}

	async multiselect<T extends string>(
		question: MultiselectQuestion<T>,
	): Promise<T[]> {
		return this.missing(question);
	}

	async choose(): Promise<string> {
		// build site replaces its files without asking, so this is a bug if reached.
		throw new Error("build site never asks before replacing a file.");
	}
}

/** site/index.md, or an error that says how to write it. */
async function readPage(root: string): Promise<string> {
	const shown = `${SOURCE}/${PAGE}`;
	const page = await readIfExists(path.join(root, SOURCE, PAGE), shown);
	if (page === undefined) throw errors.noSitePage(shown);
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
 * The settings the page uses, all from bartleby.toml: the tagline, the
 * author and their website for the byline, the page's address, and the
 * icon's initial and accent.
 * `title` is the page's # heading, which an initial question would offer from.
 */
async function pageSettings(
	config: ProjectConfig,
	title: string,
	ctx: Context,
) {
	const settingsOnly: Context = { ...ctx, prompter: new SettingsOnly() };
	const saved = (key: TextSetting) => textSetting(config, key);
	const tagline = await textValue(
		"tagline",
		undefined,
		saved("tagline"),
		{ message: questions.tagline },
		settingsOnly,
	);
	const author = await textValue(
		"author",
		undefined,
		saved("author"),
		{ message: questions.author },
		settingsOnly,
	);
	const authorWebsite = await authorWebsiteValue(
		undefined,
		config,
		settingsOnly,
	);
	const url = await urlValue(undefined, config, settingsOnly);
	const icon = await iconValues(
		undefined,
		undefined,
		config,
		title,
		settingsOnly,
	);
	return { tagline, author, authorWebsite, url, icon };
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
 * and a copy of every other file in site/. Replaces files in _site/ without asking, because
 * nobody edits them.
 */
export async function buildSite(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const source = await readPage(root);
	const page = parsePage(source);
	if (!page) throw errors.noSiteTitle(`${SOURCE}/${PAGE}`);
	const values = await pageSettings(config, page.title, ctx);

	const { accent } = values.icon;
	const named = !accent.setting.startsWith("#");
	const html = await renderHtml("site/index.html.njk", {
		page,
		...introParts(page),
		tagline: values.tagline,
		url: values.url,
		socialPreview: {
			url: new URL(SOCIAL_PREVIEW.file, values.url).href,
			width: SOCIAL_PREVIEW.width,
			height: SOCIAL_PREVIEW.height,
			alt: `${page.title}: ${values.tagline}`,
		},
		author: values.author,
		authorWebsite: values.authorWebsite,
		accentName: named ? accent.setting : null,
		accentFill: named ? null : accent.fill,
		version: (await projectVersion(root, config)) ?? null,
		bartlebyVersion: packageVersion(),
	});

	const out = path.join(root, SITE_FOLDER);
	const plan = new Plan(root).write(path.join(out, "index.html"), html);
	await planStyles(plan, out);
	planIcon(plan, out, values.icon, ctx);
	await planSocialPreview(
		plan,
		out,
		{
			name: page.title,
			tagline: values.tagline,
			address: shownAddress(values.url),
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
			throw errors.siteFileClash(`${SOURCE}/${shown}`, shown);
		plan.write(target, await readFile(path.join(root, SOURCE, file)));
	}

	return runPlan(plan, { dryRun: options.dryRun, force: true }, ctx);
}
