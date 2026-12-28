import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import type { ProjectDetails } from "../../details.js";
import { PAGE_FILE } from "../../files.js";
import { pageIgnoredBy, planSiteIgnore } from "../../gitignore.js";
import { loadCharter } from "../../icon.js";
import {
	authorBlogFlag,
	authorBlogValue,
	authorWebsiteFlag,
	authorWebsiteValue,
	checkMissing,
	type Needs,
	pageUrlFlag,
	pageUrlValue,
	repositoryFlag,
	repositoryValue,
} from "../../inputs.js";
import {
	contrastFixes,
	report,
	taglineFixes,
	warnings,
} from "../../messages.js";
import {
	type Outcome,
	Plan,
	runAddPlan,
	type WriteOptions,
	wroteNewFile,
} from "../../plan.js";
import {
	cutsTagline,
	SOCIAL_PREVIEW,
	shownAddress,
} from "../../social-preview.js";
import { printSteps, type Step } from "../../steps.js";
import { render } from "../../templates.js";
import { currentRange, PAGES_WORKFLOW } from "../../workflows.js";
import { lockStep } from "../lock.js";
import { existingProjectSteps, repositoryDetails } from "../repository.js";
import {
	checkIconFlags,
	type IconValues,
	iconNeeds,
	iconValues,
	warnLowContrast,
} from "./icon.js";
import {
	checkReadmeFlags,
	type ReadmeOptions,
	type ReadmeValues,
	readmeNeeds,
	readmeValues,
} from "./readme.js";

export interface AddSiteOptions extends ReadmeOptions, WriteOptions {
	authorWebsite?: string;
	authorBlog?: string;
	repository?: string;
	pageUrl?: string;
	initial?: string;
	accent?: string;
}

export interface SiteValues {
	readme: ReadmeValues;
	authorWebsite: string;
	/** The address of the author's blog, or null if there's none. */
	authorBlog: string | null;
	/** The repository's address, such as https://github.com/you/project. */
	repository: string;
	/** The page's address, such as https://you.github.io/project/. */
	pageUrl: string;
	icon: IconValues;
}

/**
 * Fails on any flag siteValues would turn away. Call it before asking
 * anything, so a typo in a flag doesn't cost someone the answers they typed.
 */
export async function checkSiteFlags(options: AddSiteOptions): Promise<void> {
	checkReadmeFlags(options);
	if (options.authorWebsite !== undefined)
		authorWebsiteFlag(options.authorWebsite);
	if (options.authorBlog !== undefined) authorBlogFlag(options.authorBlog);
	if (options.repository !== undefined) repositoryFlag(options.repository);
	if (options.pageUrl !== undefined) pageUrlFlag(options.pageUrl);
	await checkIconFlags(options);
}

/** The values siteValues needs. The author's blog isn't one, because it can be left out. */
export function siteNeeds(
	options: AddSiteOptions,
	config: ProjectConfig,
): Needs {
	return {
		...readmeNeeds(options, config),
		"--author-website":
			options.authorWebsite ?? textSetting(config, "author_website"),
		"--repository": options.repository ?? textSetting(config, "repository"),
		"--page-url": options.pageUrl ?? textSetting(config, "page_url"),
		...iconNeeds(options, config),
	};
}

/** Warns if the page's social preview cuts `tagline` short. `fix` is one of taglineFixes. */
export async function warnLongTagline(
	tagline: string,
	fix: string,
	ctx: Context,
): Promise<void> {
	if (!cutsTagline(await loadCharter(), tagline)) return;
	const { length } = [...tagline];
	ctx.stderr.write(
		`${warnings.longTagline(length, SOCIAL_PREVIEW.file, fix)}\n`,
	);
}

/**
 * Everything `build site` needs from bartleby.toml, and the author's blog,
 * which only a new page uses. Asks for any value that wasn't passed or saved:
 * the README values, the author's website and blog, the repository, the
 * page's address, the initial, and the accent. The questions offer what
 * `details` has. Warns about a tagline that's too long for the social preview,
 * and about an --accent that makes the icon's letter hard to read, when
 * Bartleby can't ask about it.
 */
export async function siteValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<SiteValues> {
	const readme = await readmeValues(options, config, root, ctx, details);
	const authorWebsite = await authorWebsiteValue(
		options.authorWebsite,
		config,
		ctx,
	);
	const authorBlog = await authorBlogValue(options.authorBlog, config, ctx);
	const repository = await repositoryValue(
		options.repository,
		config,
		root,
		ctx,
	);
	const pageUrl = await pageUrlValue(options.pageUrl, config, ctx, repository);
	const icon = await iconValues(options, config, readme.name, ctx);
	if (options.accent !== undefined && !ctx.prompter.interactive) {
		const fix = options.dryRun
			? contrastFixes.flag
			: contrastFixes.setting(CONFIG_FILE);
		warnLowContrast(icon.accent, fix, ctx);
	}
	const taglineFix = options.dryRun
		? taglineFixes.dryRun
		: taglineFixes.setting(CONFIG_FILE);
	await warnLongTagline(readme.tagline, taglineFix, ctx);
	return { readme, authorWebsite, authorBlog, repository, pageUrl, icon };
}

/** The page's settings, as bartleby.toml saves them. */
export function siteSettings({
	readme,
	authorWebsite,
	authorBlog,
	repository,
	pageUrl,
	icon,
}: SiteValues): Settings {
	return {
		...readme,
		author_website: authorWebsite,
		author_blog: authorBlog ?? undefined,
		repository,
		page_url: pageUrl,
		initial: icon.initial,
		accent: icon.accent.setting,
	};
}

/**
 * The Pages workflow, as the running Bartleby writes it. It runs the newest
 * Bartleby release in this version's range, such as ^0.2.0, so a dev build or
 * candidate writes a range that works after its release is out.
 */
export async function pagesWorkflow(): Promise<string> {
	return await render("site/.github/workflows/pages.yml.njk", {
		bartlebyRange: currentRange(),
	});
}

/**
 * Plans site/index.md, which starts with the name and summary and has a
 * Writing section if the author has a blog, and the Pages workflow.
 */
export async function planSite(
	plan: Plan,
	root: string,
	{ readme, authorBlog }: SiteValues,
): Promise<Plan> {
	const { name, summary } = readme;
	const blog = authorBlog ? shownAddress(authorBlog) : null;
	return plan
		.write(
			path.join(root, PAGE_FILE),
			await render("site/index.md.njk", { name, summary, blog }),
		)
		.write(path.join(root, PAGES_WORKFLOW), await pagesWorkflow());
}

/**
 * True when the plan wrote the Pages workflow where there was none, so the
 * repository's Pages settings may still need changing.
 */
export function wroteNewWorkflow(outcomes: Outcome[], root: string): boolean {
	return wroteNewFile(outcomes, path.join(root, PAGES_WORKFLOW));
}

/**
 * What a new project page needs, from the flags, bartleby.toml, or a question.
 * Warns when .gitignore ignores site/, because the workflow can't build a page
 * git leaves out.
 */
export async function newSiteValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	ctx: Context,
): Promise<SiteValues> {
	await checkSiteFlags(options);
	checkMissing(siteNeeds(options, config), ctx);
	const values = await siteValues(options, config, ctx.cwd, ctx);
	const ignoredBy = await pageIgnoredBy(ctx.cwd);
	if (ignoredBy.length > 0)
		ctx.stderr.write(`${warnings.pageIgnored(ignoredBy)}\n`);
	return values;
}

/**
 * After a command writes the page: how to create the GitHub repository, or set
 * its details, and how to change its settings for a new Pages workflow. `page`
 * has the page's settings, and `changed` names the ones just saved.
 */
export async function siteSteps(
	config: ProjectConfig,
	page: Settings,
	changed: string[],
	outcomes: Outcome[],
	ctx: Context,
): Promise<(Step | undefined)[]> {
	const steps: (Step | undefined)[] = [];
	const github = repositoryDetails(config, page);
	if (github)
		steps.push(
			...(await existingProjectSteps(github, changed, ctx.cwd)),
			await lockStep(outcomes, ctx.cwd),
		);
	if (wroteNewWorkflow(outcomes, ctx.cwd)) steps.push(report.pagesNext);
	return steps;
}

/**
 * Writes site/index.md and the Pages workflow, adds _site/ to .gitignore,
 * and saves what `build site` needs in bartleby.toml. Prints the steps to publish
 * the page and see it.
 */
export async function addSite(options: AddSiteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const values = await newSiteValues(options, config, ctx);
	const page = siteSettings(values);
	const settings = updateConfig(config, page);
	const plan = await planSite(new Plan(ctx.cwd), ctx.cwd, values);
	await planSiteIgnore(plan, ctx.cwd);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	const outcomes = await runAddPlan(plan, options, ctx);
	if (options.dryRun) return;
	const steps = await siteSteps(config, page, settings.changed, outcomes, ctx);
	if (wroteNewWorkflow(outcomes, ctx.cwd)) steps.push(report.previewPage);
	printSteps(steps, ctx);
}
