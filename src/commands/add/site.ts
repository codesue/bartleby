import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { offeredDetails, type ProjectDetails } from "../../details.js";
import { pageIgnoredBy, planSiteIgnore } from "../../gitignore.js";
import { loadCharter } from "../../icon.js";
import {
	authorWebsiteFlag,
	authorWebsiteValue,
	checkMissing,
	type Needs,
	projectOffers,
	repositoryFlag,
	repositoryValue,
	siteUrlFlag,
	siteUrlValue,
} from "../../inputs.js";
import {
	contrastFixes,
	report,
	taglineFixes,
	warnings,
} from "../../messages.js";
import { type Outcome, Plan, type WriteOptions } from "../../plan.js";
import { cutsTagline, SOCIAL_PREVIEW } from "../../social-preview.js";
import { printSteps, type Step } from "../../steps.js";
import { render } from "../../templates.js";
import { currentRange, PAGES_WORKFLOW } from "../../workflows.js";
import { changeSettings } from "../change-settings.js";
import {
	deletedWorkflow,
	publishSteps,
	reportLeftOut,
	restoreStep,
	workflowSteps,
	wroteNewWorkflow,
} from "../pages.js";
import { planPage } from "../project-files.js";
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
	repository?: string;
	siteUrl?: string;
	initial?: string;
	accent?: string;
}

export interface MainSiteValues {
	readme: ReadmeValues;
	authorWebsite: string;
	/** The repository's address, such as https://github.com/you/project. */
	repository: string;
}

export interface SiteValues extends MainSiteValues {
	/** The site's address, such as https://you.github.io/project/. */
	siteUrl: string;
	icon: IconValues;
}

/**
 * Fails on any flag siteValues would reject. Call it before asking
 * anything, so a typo in a flag doesn't cost someone the answers they typed.
 */
export async function checkSiteFlags(options: AddSiteOptions): Promise<void> {
	checkReadmeFlags(options);
	if (options.authorWebsite !== undefined)
		authorWebsiteFlag(options.authorWebsite);
	if (options.repository !== undefined) repositoryFlag(options.repository);
	if (options.siteUrl !== undefined) siteUrlFlag(options.siteUrl);
	await checkIconFlags(options);
}

/** The values siteValues needs. */
export function siteNeeds(
	options: AddSiteOptions,
	config: ProjectConfig,
): Needs {
	return {
		...readmeNeeds(options, config),
		"--author-website":
			options.authorWebsite ?? textSetting(config, "author_website"),
		"--repository": options.repository ?? textSetting(config, "repository"),
		"--site-url": options.siteUrl ?? textSetting(config, "site_url"),
		...iconNeeds(options, config),
	};
}

/** The warning for a tagline that the page's social preview cuts short, or undefined if it fits. `fix` is one of taglineFixes. */
export async function longTaglineWarning(
	tagline: string,
	fix: string,
): Promise<string | undefined> {
	if (!cutsTagline(await loadCharter(), tagline)) return undefined;
	const { length } = [...tagline];
	return warnings.longTagline(length, SOCIAL_PREVIEW.file, fix);
}

/**
 * The first half of siteValues: the README values, the author's website, and
 * the repository.
 */
export async function mainSiteValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<MainSiteValues> {
	const readme = await readmeValues(options, config, root, ctx, details);
	const authorWebsite = await authorWebsiteValue(
		options.authorWebsite,
		config,
		ctx,
	);
	const repository = await repositoryValue(
		options.repository,
		config,
		root,
		ctx,
	);
	return { readme, authorWebsite, repository };
}

/** The second half of siteValues: the site's address, the initial, and the accent. */
export async function pageValues(
	main: MainSiteValues,
	options: AddSiteOptions,
	config: ProjectConfig,
	ctx: Context,
): Promise<SiteValues> {
	const siteUrl = await siteUrlValue(
		options.siteUrl,
		config,
		ctx,
		main.repository,
	);
	const icon = await iconValues(options, config, main.readme.name, ctx);
	return { ...main, siteUrl, icon };
}

/**
 * Everything `build site` needs from bartleby.toml. Asks for any value that
 * wasn't passed or saved. The questions offer what `details` has.
 */
export async function siteValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<SiteValues> {
	const main = await mainSiteValues(options, config, root, ctx, details);
	return await pageValues(main, options, config, ctx);
}

/**
 * Warns about a tagline that's too long for the social preview, and about an
 * --accent that makes the icon's letter hard to read, when Bartleby can't ask
 * about it.
 */
export async function warnSiteValues(
	{ readme, icon }: SiteValues,
	options: AddSiteOptions,
	ctx: Context,
): Promise<void> {
	if (options.accent !== undefined && !ctx.prompter.interactive) {
		const fix = options.dryRun
			? contrastFixes.flag
			: contrastFixes.setting(CONFIG_FILE);
		warnLowContrast(icon.accent, fix, ctx);
	}
	const taglineFix = options.dryRun
		? taglineFixes.dryRun
		: taglineFixes.setting(CONFIG_FILE);
	const longTagline = await longTaglineWarning(readme.tagline, taglineFix);
	if (longTagline) ctx.stderr.write(`${longTagline}\n`);
}

/** The page's settings, as bartleby.toml saves them. */
export function siteSettings({
	readme,
	authorWebsite,
	repository,
	siteUrl,
	icon,
}: SiteValues): Settings {
	return {
		...readme,
		author_website: authorWebsite,
		repository,
		site_url: siteUrl,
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

/** Plans site/index.md and the Pages workflow, unless `leavesOutWorkflow`. */
export async function planSite(
	plan: Plan,
	root: string,
	{ readme }: SiteValues,
	leavesOutWorkflow = false,
): Promise<Plan> {
	await planPage(plan, root, readme);
	if (!leavesOutWorkflow)
		plan.write(path.join(root, PAGES_WORKFLOW), await pagesWorkflow());
	return plan;
}

/**
 * What a new project page needs, from the flags, bartleby.toml, or a question.
 * The questions offer what it finds in the project's files.
 * Warns when .gitignore ignores site/, because the workflow can't build a page
 * git leaves out.
 */
export async function newSiteValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	ctx: Context,
): Promise<SiteValues> {
	await checkSiteFlags(options);
	const details = await offeredDetails(ctx.cwd);
	await checkMissing(
		siteNeeds(options, config),
		ctx,
		projectOffers(options, config, ctx.cwd, details),
	);
	const values = await siteValues(options, config, ctx.cwd, ctx, details);
	await warnSiteValues(values, options, ctx);
	const ignoredBy = await pageIgnoredBy(ctx.cwd);
	if (ignoredBy.length > 0)
		ctx.stderr.write(`${warnings.pageIgnored(ignoredBy)}\n`);
	return values;
}

/**
 * After a command writes the page: how to create the GitHub repository, or set
 * its details, and how to publish the site at `address`. `page` has the page's
 * settings, and `changed` names the ones just saved.
 */
export async function siteSteps(
	config: ProjectConfig,
	page: Settings,
	address: string,
	changed: string[],
	outcomes: Outcome[],
	ctx: Context,
): Promise<(Step | undefined)[]> {
	const steps: (Step | undefined)[] = [];
	const github = repositoryDetails(config, page);
	if (github)
		steps.push(...(await existingProjectSteps(github, changed, ctx.cwd)));
	const isOnGithub = github !== undefined;
	steps.push(
		...(await workflowSteps(address, isOnGithub, outcomes, ctx.cwd)),
		...(await publishSteps(config, address, outcomes, ctx.cwd)),
	);
	return steps;
}

/**
 * Writes site/index.md and the Pages workflow, adds _site/ to .gitignore,
 * and saves what `build site` needs in bartleby.toml. Leaves out a workflow
 * that was deleted for a site on another host. Prints the steps to publish the
 * page and see it.
 */
export async function addSite(options: AddSiteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const values = await newSiteValues(options, config, ctx);
	const page = siteSettings(values);
	const leavesOut = await deletedWorkflow(config, values.siteUrl, ctx.cwd);
	const { outcomes, changed } = await changeSettings(
		config,
		page,
		async (from, quiet) => {
			const saved = await siteValues({}, from, ctx.cwd, quiet);
			const plan = new Plan(ctx.cwd);
			await planSite(plan, ctx.cwd, saved, leavesOut);
			await planSiteIgnore(plan, ctx.cwd);
			return plan;
		},
		options,
		ctx,
	);
	if (leavesOut) reportLeftOut(options.dryRun ?? false, ctx);
	if (options.dryRun) return;
	const steps = await siteSteps(
		config,
		page,
		values.siteUrl,
		changed,
		outcomes,
		ctx,
	);
	if (leavesOut) steps.push(restoreStep(values.repository));
	if (wroteNewWorkflow(outcomes, ctx.cwd)) steps.push(report.previewPage);
	printSteps(steps, ctx);
}
