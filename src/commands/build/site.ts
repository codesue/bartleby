import type { Dirent } from "node:fs";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { Token } from "markdown-it";
import type { Font } from "opentype.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type TextSetting,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import type { BartlebyError } from "../../errors.js";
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
	type IgnoredWarnings,
	type NamedWarning,
	readIgnored,
} from "../../ignored.js";
import {
	authorWebsiteValue,
	repositoryValue,
	sitePath,
	siteUrlValue,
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
	withName,
} from "../../messages.js";
import { packageVersion } from "../../paths.js";
import { displayPath, Plan, runPlan, type WriteOptions } from "../../plan.js";
import { NonInteractivePrompter } from "../../prompter.js";
import { formatVersion, parseVersion } from "../../semver.js";
import {
	changeLinks,
	emptySections,
	markdown,
	type Page,
	parsePage,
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
import { iconValues, lowContrastWarning, planIcon } from "../add/icon.js";
import { longTaglineWarning } from "../add/site.js";
import { planStyles } from "../add/styles.js";
import {
	type Docs,
	docsPlaces,
	notListed,
	planDocs,
	type ReadPage,
	readDocs,
	readDocsPages,
} from "./docs.js";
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
 * Every other file in site/, as paths relative to site/. A link to a file
 * counts as that file. `leftOut` is any other link, such as one to a directory.
 */
async function otherFiles(
	root: string,
): Promise<{ files: string[]; leftOut: string[] }> {
	const directory = path.join(root, PAGE_DIRECTORY);
	const files: string[] = [];
	const leftOut: string[] = [];
	const entries = await directoryEntries(directory, `${PAGE_DIRECTORY}/`);
	for (const entry of entries) {
		const full = path.join(entry.parentPath, entry.name);
		const file = path.relative(directory, full);
		if (PAGE_SOURCES.includes(file)) continue;
		if (entry.isFile()) files.push(file);
		if (!entry.isSymbolicLink()) continue;
		const target = await stat(full).catch(() => undefined);
		if (target?.isFile()) files.push(file);
		else leftOut.push(file);
	}
	return { files: files.sort(), leftOut };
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
	"site_url",
	"initial",
	"accent",
];

/** The settings the page needs that bartleby.toml doesn't have. */
export function missingPageSettings(config: ProjectConfig): TextSetting[] {
	return PAGE_SETTINGS.filter((key) => textSetting(config, key) === undefined);
}

/**
 * The settings the page uses: the tagline, the author and their website for
 * the byline, the repository, the site's address, and the icon's initial and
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
	const siteUrl = await siteUrlValue(undefined, config, ctx, repository);
	const icon = await iconValues({}, config, title, ctx);
	return { tagline, author, authorWebsite, repository, siteUrl, icon };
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

/** Prints a warning that a project can ignore, unless this one does. */
function warn(
	warning: NamedWarning,
	ignored: IgnoredWarnings,
	ctx: Context,
): void {
	for (const kept of ignored.keep([warning]))
		ctx.stderr.write(`${withName(kept)}\n`);
}

/** Says how many warnings the project ignored, if it did. */
function reportIgnored(ignored: IgnoredWarnings, ctx: Context): void {
	const summary = ignored.summary();
	if (summary) ctx.stderr.write(`${summary}\n`);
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
	ignored: IgnoredWarnings,
	ctx: Context,
): Promise<Plan> {
	const longTagline = await longTaglineWarning(
		text.tagline,
		taglineFixes.rebuild(CONFIG_FILE),
	);
	if (longTagline)
		warn({ name: "long-tagline", text: longTagline }, ignored, ctx);
	const missing = missingCharacters(charter, [
		text.name,
		text.tagline,
		text.address,
	]);
	if (missing.length > 0) {
		const text = warnings.charactersLeftOut(SOCIAL_PREVIEW.file, missing);
		warn({ name: "missing-characters", text }, ignored, ctx);
	}

	// A custom accent's links use ink on the page, so they do here too.
	const colors = await darkColors();
	let linkColor = colors.ink;
	if (link.named) linkColor = colors.links.get(link.accent) ?? colors.ink;
	const png = drawSocialPreview(charter, text, { ...colors, link: linkColor });
	return plan.write(path.join(directory, SOCIAL_PREVIEW.file), png);
}

/** What a site is built from. */
export interface SiteSource {
	/** The project page, with the links it has on the site. */
	tokens: Token[];
	/** The other files in site/, and the links there that the site leaves out, as in otherFiles. */
	files: string[];
	leftOut: string[];
	docs: Docs | undefined;
	/** The errors in the docs' contents that stop the build, as in readDocs. */
	docsProblems: BartlebyError[];
	docsPages: ReadPage[];
	site: Site;
}

/**
 * Reads the project page, whose Markdown is `source`, and the docs, and works
 * out where every link in them goes. Writes and prints nothing, so
 * `bartleby check` finds the same links, sections, and problems as the build.
 */
export async function readSite(
	root: string,
	config: ProjectConfig,
	source: string,
	repository: string,
): Promise<SiteSource> {
	const { docs, problems } = await readDocs(root, config);
	const { files, leftOut } = await otherFiles(root);
	const pageFile = path.join(root, PAGE_FILE);
	const site: Site = {
		root,
		places: new Map([
			[pageFile, ""],
			...sitePlaces(root, files),
			...(docs ? docsPlaces(docs) : []),
		]),
		docs: docs?.directory,
		repository,
		images: new Map(),
		broken: [],
		notOnSite: [],
	};
	const tokens = markdown.parse(source, {});
	await changeLinks(tokens, (link) => siteLink(site, pageFile, link));
	const docsPages = docs ? await readDocsPages(docs, site) : [];
	return {
		tokens,
		files,
		leftOut,
		docs,
		docsProblems: problems,
		docsPages,
		site,
	};
}

/**
 * Names each page that the docs leave out, with the links to it. On stderr,
 * like a warning, in case the page was left out by mistake.
 */
async function reportLeftOut(
	docs: Docs,
	{ root, notOnSite }: Site,
	dryRun: boolean,
	ignored: IgnoredWarnings,
	ctx: Context,
): Promise<void> {
	const lines = dryRun ? report.dryRun : report.done;
	const found = await notListed(docs);
	const files = new Set([
		...found.map((file) => displayPath(root, file)),
		// A link can lead to a page that notListed doesn't find, such as one in a
		// linked directory.
		...notOnSite.map(({ to }) => to),
	]);
	for (const file of files) {
		const links = notOnSite.filter(({ to }) => to === file);
		const text = lines.notListed(file, docs.indexShown, links);
		warn({ name: "docs-not-listed", file, text }, ignored, ctx);
	}
}

/** Stops the build if there's a problem in the docs' contents or any link is broken. */
async function checkSource(
	{ docs, docsProblems, leftOut, site }: SiteSource,
	ignored: IgnoredWarnings,
	ctx: Context,
): Promise<void> {
	const [docsProblem] = docsProblems;
	if (docsProblem) throw docsProblem;
	for (const file of leftOut)
		ctx.stderr.write(`${warnings.linkLeftOut(shownInSite(file))}\n`);
	if (site.broken.length === 0) return;
	// Nothing gets written, so this says what the build would leave out.
	if (docs) await reportLeftOut(docs, site, true, ignored, ctx);
	reportIgnored(ignored, ctx);
	throw errors.brokenLinks(site.broken);
}

type PageValues = Awaited<ReturnType<typeof pageSettings>>;

/** True for an accent such as moss, and false for a custom color such as #8db872. */
function isNamed(accent: string): boolean {
	return !accent.startsWith("#");
}

/** What the templates for the project page, the docs, and 404.html have in common. */
function sharedValues(
	title: string,
	values: PageValues,
	version: string | undefined,
) {
	const { accent } = values.icon;
	const named = isNamed(accent.setting);
	return {
		tagline: values.tagline,
		socialPreview: {
			url: new URL(SOCIAL_PREVIEW.file, values.siteUrl).href,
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
}

/** Plans index.html, and 404.html unless site/ has one. `head` is site/head.html, if there is one. */
async function planPages(
	plan: Plan,
	out: string,
	{ tokens, files, docs }: SiteSource,
	title: string,
	siteUrl: string,
	head: string | undefined,
	shared: ReturnType<typeof sharedValues>,
): Promise<void> {
	// The same page as before, now with the links it has on the site.
	const page = toPage(tokens);
	if (!page) throw errors.noSiteTitle(PAGE_FILE);
	const html = await renderHtml("site/index.html.njk", {
		...shared,
		page,
		...introParts(page),
		url: siteUrl,
		head: head?.trim() || null,
	});
	plan.write(path.join(out, "index.html"), html);

	// A project's own 404.html is copied with the other files in site/.
	if (files.includes(NOT_FOUND_FILE)) return;
	const notFound = await renderHtml("site/404.html.njk", {
		...shared,
		name: title,
		base: sitePath(siteUrl),
		hasDocs: docs !== undefined,
	});
	plan.write(path.join(out, NOT_FOUND_FILE), notFound);
}

/** Plans the favicons and the social preview, warning first about an accent that's hard to read. */
async function planImages(
	plan: Plan,
	out: string,
	title: string,
	{ icon, tagline, siteUrl }: PageValues,
	ignored: IgnoredWarnings,
	ctx: Context,
): Promise<void> {
	const { accent, font } = icon;
	const lowContrast = lowContrastWarning(
		accent,
		contrastFixes.rebuild(CONFIG_FILE),
	);
	if (lowContrast)
		warn({ name: "low-contrast", text: lowContrast }, ignored, ctx);
	planIcon(plan, out, icon);
	const named = isNamed(accent.setting);
	await planSocialPreview(
		plan,
		out,
		{ name: title, tagline, address: shownAddress(siteUrl) },
		{ accent: accent.setting, named },
		font,
		ignored,
		ctx,
	);
}

/** Plans a copy of each of these files in site/. Fails on one with the name of a file the build writes. */
async function planCopies(
	plan: Plan,
	root: string,
	out: string,
	files: string[],
): Promise<void> {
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
}

/**
 * Builds the project page into _site/: index.html from site/index.md and
 * site/head.html, with bartleby.css, fonts.css, the fonts, copy-buttons.js, the
 * favicons, and the social preview, a 404.html unless site/ has one, the docs if
 * the project has any, and a copy of every other file in site/. At the end,
 * names each page that the docs leave out, with the links to it. Stops if any
 * links are broken, after it has found them all. Leaves out the warnings that
 * bartleby.toml says to ignore, and says how many.
 * Replaces files in _site/ without asking, because nobody edits them, and warns
 * about any it didn't write.
 */
export async function buildSite(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const markdownText = await readPage(root);
	const title = parsePage(markdownText)?.title;
	if (title === undefined) throw errors.noSiteTitle(PAGE_FILE);
	const missing = missingPageSettings(config);
	if (missing.length > 0) throw errors.missingSettings(CONFIG_FILE, missing);
	// Never ask, so the Pages workflow can't stall on a question.
	const prompter = new NonInteractivePrompter();
	const values = await pageSettings(config, title, { ...ctx, prompter });
	const { repository, siteUrl } = values;

	const ignored = readIgnored(config, ctx);
	const empty = emptySections(markdownText);
	if (empty.length > 0)
		ctx.stderr.write(`${warnings.emptySections(PAGE_FILE, empty)}\n`);
	const source = await readSite(root, config, markdownText, repository);
	await checkSource(source, ignored, ctx);
	const { files, docs, docsPages, site } = source;

	const head = await readIfExists(path.join(root, HEAD_FILE), HEAD_FILE);
	const version = await projectVersion(root, config);
	const shared = sharedValues(title, values, version);
	const out = path.join(root, SITE_DIRECTORY);
	const plan = new Plan(root);
	await planPages(plan, out, source, title, siteUrl, head, shared);
	await planStyles(plan, out);
	await planImages(plan, out, title, values, ignored, ctx);
	if (docs) {
		const docsValues = { ...shared, name: title, siteUrl };
		await planDocs(plan, out, docs, docsPages, site, docsValues, ctx);
	}
	await planCopies(plan, root, out, files);

	const outcomes = await runPlan(
		plan,
		{ dryRun: options.dryRun, force: true },
		ctx,
	);
	if (docs)
		await reportLeftOut(docs, site, options.dryRun ?? false, ignored, ctx);
	const others = await notInBuild(plan, out);
	if (others.length > 0) ctx.stderr.write(`${warnings.notInBuild(others)}\n`);
	reportIgnored(ignored, ctx);
	return outcomes;
}
