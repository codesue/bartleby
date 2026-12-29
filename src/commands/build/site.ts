import type { Dirent } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { Font } from "opentype.js";
import {
	CONFIG_FILE,
	oldNames,
	type ProjectConfig,
	readProjectConfig,
	type TextSetting,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import {
	exists,
	HEAD_FILE,
	NOT_FOUND_FILE,
	PAGE_DIRECTORY,
	PAGE_FILE,
	readBytes,
	readIfExists,
} from "../../files.js";
import { releaseLink } from "../../github.js";
import { SITE_DIRECTORY } from "../../gitignore.js";
import {
	authorWebsiteValue,
	pageUrlValue,
	repositoryValue,
	sitePath,
	textValue,
} from "../../inputs.js";
import {
	contrastFixes,
	describeFsError,
	errors,
	questions,
	report,
	taglineFixes,
	warnings,
} from "../../messages.js";
import { packageVersion } from "../../paths.js";
import { Plan, runPlan, type WriteOptions } from "../../plan.js";
import { NonInteractivePrompter } from "../../prompter.js";
import { formatVersion, parseVersion } from "../../semver.js";
import {
	changeLinks,
	emptySections,
	markdown,
	type Page,
	toPage,
} from "../../site.js";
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
import { warnLongTagline } from "../add/site.js";
import { planStyles } from "../add/styles.js";
import { docsPlaces, notListed, planDocs, readDocs } from "./docs.js";
import { type Site, siteLink } from "./links.js";

/** site/index.md, or an error that says how to write it. */
async function readPage(root: string): Promise<string> {
	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	if (page === undefined) throw errors.noSitePage(PAGE_FILE);
	return page;
}

/**
 * Everything in `directory` and the directories in it. It doesn't look inside
 * a link. `shown` is the directory as the reader sees it, such as site/.
 */
async function directoryEntries(
	directory: string,
	shown: string,
): Promise<Dirent[]> {
	// Not readdir's recursive option, which looks inside links in some versions of Node.
	const entries: Dirent[] = [];
	const directories = [directory];
	try {
		// The loop also reaches the directories added along the way.
		for (const current of directories) {
			for (const entry of await readdir(current, { withFileTypes: true })) {
				entries.push(entry);
				if (entry.isDirectory())
					directories.push(path.join(current, entry.name));
			}
		}
	} catch (error) {
		throw errors.cannotReadFile(shown, describeFsError(error, "read"));
	}
	return entries;
}

/** The files in site/ that become part of index.html, so they aren't copied. */
const PAGE_SOURCES = [PAGE_FILE, HEAD_FILE].map((file) => path.basename(file));

/**
 * Every other file in site/, as paths relative to site/. A link
 * to a file counts as that file. Warns about any other link, such as one to a
 * directory, and leaves it out.
 */
async function otherFiles(root: string, ctx: Context): Promise<string[]> {
	const directory = path.join(root, PAGE_DIRECTORY);
	const files: string[] = [];
	const entries = await directoryEntries(directory, `${PAGE_DIRECTORY}/`);
	for (const entry of entries) {
		const full = path.join(entry.parentPath, entry.name);
		const file = path.relative(directory, full);
		if (PAGE_SOURCES.includes(file)) continue;
		if (entry.isFile()) files.push(file);
		if (!entry.isSymbolicLink()) continue;
		const target = await stat(full).catch(() => undefined);
		if (target?.isFile()) files.push(file);
		else ctx.stderr.write(`${warnings.linkLeftOut(shownInSite(file))}\n`);
	}
	return files.sort();
}

/**
 * Where each of these files in site/ goes in _site/, by its absolute path. A
 * directory with an index.html is a page too, such as demo/.
 */
function sitePlaces(root: string, files: string[]): [string, string][] {
	return files.flatMap((file): [string, string][] => {
		const full = path.join(root, PAGE_DIRECTORY, file);
		const place = file.split(path.sep).join("/");
		if (path.basename(file) !== "index.html") return [[full, place]];
		return [
			[full, place],
			[path.dirname(full), place.replace(/index\.html$/, "")],
		];
	});
}

/** A path relative to site/ as the reader sees it, such as site/images/shot.png. */
function shownInSite(file: string): string {
	return `${PAGE_DIRECTORY}/${file.split(path.sep).join("/")}`;
}

/**
 * The files in _site/ that `plan` doesn't write, such as a copy of one since
 * removed from site/. A link counts as a file, so nothing outside _site/ is
 * listed. Leaves out .DS_Store, which Finder adds.
 */
async function notInBuild(plan: Plan, directory: string): Promise<string[]> {
	// A dry run doesn't make _site/.
	if (!(await exists(directory))) return [];
	// On a Mac, Shot.png and shot.png are the same file.
	const written = new Set(plan.files.map((file) => file.path.toLowerCase()));
	const files: string[] = [];
	for (const entry of await directoryEntries(directory, SITE_DIRECTORY)) {
		if (entry.isDirectory() || entry.name === ".DS_Store") continue;
		const file = path.join(entry.parentPath, entry.name);
		if (!written.has(file.toLowerCase())) files.push(plan.display(file));
	}
	return files.sort();
}

/** The settings the page needs. */
const PAGE_SETTINGS: TextSetting[] = [
	"tagline",
	"author",
	"author_website",
	"repository",
	"page_url",
	"initial",
	"accent",
];

/** The settings the page needs that bartleby.toml doesn't have. */
export function missingPageSettings(config: ProjectConfig): TextSetting[] {
	return PAGE_SETTINGS.filter((key) => textSetting(config, key) === undefined);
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
	const repository = await repositoryValue(undefined, config, ctx.cwd, ctx);
	const pageUrl = await pageUrlValue(undefined, config, ctx, repository);
	const icon = await iconValues({}, config, title, ctx);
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
	return releaseLink(repository, formatVersion(parsed)) ?? null;
}

/** The page's intro, split so its first text joins the title and tagline. */
function introParts(page: Page) {
	const [first, ...rest] = page.intro;
	if (first && !first.wide) return { lead: first.html, rest };
	return { lead: undefined, rest: page.intro };
}

/**
 * Plans the social preview in `directory`, warning first about a tagline it
 * cuts short, and any characters Charter doesn't have, which are left out.
 */
async function planSocialPreview(
	plan: Plan,
	directory: string,
	text: SocialPreviewText,
	link: { accent: string; named: boolean },
	charter: Font,
	ctx: Context,
): Promise<Plan> {
	await warnLongTagline(text.tagline, taglineFixes.rebuild(CONFIG_FILE), ctx);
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
	return plan.write(path.join(directory, SOCIAL_PREVIEW.file), png);
}

/**
 * Builds the project page into _site/: index.html from site/index.md and
 * site/head.html, with bartleby.css, fonts.css, the fonts, copy-buttons.js, the
 * favicons, and the social preview, a 404.html unless site/ has one, the docs if
 * the project has any, and a copy of every other file in site/. Names each page
 * that the docs leave out.
 * Replaces files in _site/ without asking, because nobody edits them, and warns
 * about any it didn't write.
 */
export async function buildSite(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const source = await readPage(root);
	const tokens = markdown.parse(source, {});
	const title = toPage(tokens)?.title;
	if (title === undefined) throw errors.noSiteTitle(PAGE_FILE);
	const [renamed] = oldNames(config);
	if (renamed)
		throw errors.renamedSetting(CONFIG_FILE, renamed.from, renamed.to);
	const missing = missingPageSettings(config);
	if (missing.length > 0) throw errors.missingSettings(CONFIG_FILE, missing);
	// Never ask, so the Pages workflow can't stall on a question.
	const prompter = new NonInteractivePrompter();
	const values = await pageSettings(config, title, { ...ctx, prompter });

	const empty = emptySections(source);
	if (empty.length > 0)
		ctx.stderr.write(`${warnings.emptySections(PAGE_FILE, empty)}\n`);

	const head = await readIfExists(path.join(root, HEAD_FILE), HEAD_FILE);
	const version = await projectVersion(root, config);
	const { accent } = values.icon;
	const named = !accent.setting.startsWith("#");
	// What the project page and the docs have in common.
	const shared = {
		tagline: values.tagline,
		socialPreview: {
			url: new URL(SOCIAL_PREVIEW.file, values.pageUrl).href,
			width: SOCIAL_PREVIEW.width,
			height: SOCIAL_PREVIEW.height,
			alt: `${title}: ${values.tagline}`,
		},
		author: values.author,
		authorWebsite: values.authorWebsite,
		accentName: named ? accent.setting : null,
		accentFill: named ? null : accent.fill,
		version: version ?? null,
		releaseLink: version ? releasePage(values.repository, version) : null,
		bartlebyVersion: packageVersion(),
	};
	const out = path.join(root, SITE_DIRECTORY);
	const plan = new Plan(root);
	const docs = await readDocs(root, config);
	const files = await otherFiles(root, ctx);
	const pageFile = path.join(root, PAGE_FILE);
	const site: Site = {
		plan,
		out,
		places: new Map([
			[pageFile, ""],
			...sitePlaces(root, files),
			...(docs ? docsPlaces(docs) : []),
		]),
		docs: docs?.directory,
		repository: values.repository,
	};
	await changeLinks(tokens, (url, isImage) =>
		siteLink(site, pageFile, url, isImage),
	);
	// The same page as before, now with the links it has on the site.
	const page = toPage(tokens);
	if (!page) throw errors.noSiteTitle(PAGE_FILE);
	const html = await renderHtml("site/index.html.njk", {
		...shared,
		page,
		...introParts(page),
		url: values.pageUrl,
		head: head?.trim() || null,
	});

	plan.write(path.join(out, "index.html"), html);
	// A project's own 404.html is copied with the other files in site/.
	if (!files.includes(NOT_FOUND_FILE)) {
		const notFound = await renderHtml("site/404.html.njk", {
			...shared,
			name: title,
			base: sitePath(values.pageUrl),
			hasDocs: docs !== undefined,
		});
		plan.write(path.join(out, NOT_FOUND_FILE), notFound);
	}
	await planStyles(plan, out);
	warnLowContrast(accent, contrastFixes.rebuild(CONFIG_FILE), ctx);
	planIcon(plan, out, values.icon);
	await planSocialPreview(
		plan,
		out,
		{
			name: title,
			tagline: values.tagline,
			address: shownAddress(values.pageUrl),
		},
		{ accent: accent.setting, named },
		values.icon.font,
		ctx,
	);

	if (docs) {
		const docsValues = { ...shared, name: title, pageUrl: values.pageUrl };
		await planDocs(docs, site, docsValues, ctx);
		// On stderr, like a warning, in case the page was left out by mistake.
		const lines = options.dryRun ? report.dryRun : report.done;
		const index = plan.display(path.join(docs.directory, "index.md"));
		for (const file of await notListed(docs))
			ctx.stderr.write(`${lines.notListed(plan.display(file), index)}\n`);
	}

	const written = new Set(plan.files.map((file) => file.path));
	for (const file of files) {
		const target = path.join(out, file);
		const shown = shownInSite(file);
		if (written.has(target))
			throw errors.siteFileClash(
				shown,
				file.split(path.sep).join("/"),
				SITE_DIRECTORY,
			);
		const source = path.join(root, PAGE_DIRECTORY, file);
		plan.write(target, await readBytes(source, shown));
	}

	const outcomes = await runPlan(
		plan,
		{ dryRun: options.dryRun, force: true },
		ctx,
	);
	const others = await notInBuild(plan, out);
	if (others.length > 0) ctx.stderr.write(`${warnings.notInBuild(others)}\n`);
	return outcomes;
}
