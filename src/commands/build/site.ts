import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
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
import { authorWebsiteValue, textValue } from "../../inputs.js";
import { errors, questions } from "../../messages.js";
import { assetPath, packageVersion, readAsset } from "../../paths.js";
import { Plan, runPlan, type WriteOptions } from "../../plan.js";
import type {
	MultiselectQuestion,
	Prompter,
	SelectQuestion,
	TextQuestion,
} from "../../prompter.js";
import { type Page, parsePage } from "../../site.js";
import { renderHtml } from "../../templates.js";
import { projectVersion } from "../../versions.js";
import { iconValues, planIcon } from "../add/icon.js";

/** The page you edit, and the folder its files sit in. */
const SOURCE = "site";
const PAGE = "index.md";

/**
 * Never asks: a setting that isn't in .bartleby.toml is an error naming it,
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

	async confirm(): Promise<boolean> {
		// build site replaces its files without asking, so this is a bug if reached.
		throw new Error("build site never asks for confirmation.");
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

/** The web fonts and their licenses. The OTF is only for drawing icons. */
async function fontFiles(): Promise<string[]> {
	const files = await readdir(assetPath("fonts"));
	return files.filter((file) => /\.(woff2|txt)$/.test(file)).sort();
}

/**
 * The settings the page uses, all from .bartleby.toml: the tagline, the
 * author and their website for the byline, and the icon's initial and accent.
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
	const icon = await iconValues(
		undefined,
		undefined,
		config,
		title,
		settingsOnly,
		"--initial",
	);
	return { tagline, author, authorWebsite, icon };
}

/** The page's intro, split so its first text joins the title and tagline. */
function introParts(page: Page) {
	const [first, ...rest] = page.intro;
	if (first && !first.wide) return { lead: first.html, rest };
	return { lead: undefined, rest: page.intro };
}

/**
 * Builds the project page into _site/: index.html from site/index.md, with
 * bartleby.css, fonts.css, the fonts and the favicons, and a copy of every
 * other file in site/. Replaces files in _site/ without asking, because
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
		author: values.author,
		authorWebsite: values.authorWebsite,
		accentName: named ? accent.setting : null,
		accentFill: named ? null : accent.fill,
		version: (await projectVersion(root, config)) ?? null,
		bartlebyVersion: packageVersion(),
	});

	const out = path.join(root, SITE_FOLDER);
	const plan = new Plan(root)
		.write(path.join(out, "index.html"), html)
		.write(path.join(out, "bartleby.css"), await readAsset("bartleby.css"))
		.write(path.join(out, "fonts.css"), await readAsset("fonts.css"));
	for (const file of await fontFiles())
		plan.write(path.join(out, "fonts", file), await readAsset("fonts", file));
	planIcon(plan, out, values.icon, ctx);

	const written = new Set(plan.files.map((file) => file.path));
	for (const file of await otherFiles(root)) {
		const target = path.join(out, file);
		const shown = file.split(path.sep).join("/");
		if (written.has(target))
			throw errors.siteFileClash(`${SOURCE}/${shown}`, shown);
		plan.write(target, await readFile(path.join(root, SOURCE, file)));
	}

	return runPlan(plan, { preferNot: options.preferNot, force: true }, ctx);
}
