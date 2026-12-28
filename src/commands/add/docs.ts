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
import { exists, PAGE_DIRECTORY, PAGE_FILE } from "../../files.js";
import { planSiteIgnore } from "../../gitignore.js";
import { checkMissing, flagFor, type Needs } from "../../inputs.js";
import { pathToLink } from "../../link-paths.js";
import { errors, report } from "../../messages.js";
import { type Outcome, Plan, runAddPlan } from "../../plan.js";
import { printSteps, type Step } from "../../steps.js";
import { render } from "../../templates.js";
import { checkReadmeFlags, nameValue, summaryValue } from "./readme.js";
import {
	type AddSiteOptions,
	newSiteValues,
	planSite,
	siteSettings,
	siteSteps,
} from "./site.js";

/** Where the docs go in a project that hasn't saved docs_directory. */
const DOCS_DIRECTORY = "docs";

/** The flags that only a new project page uses. The docs use the others, --name and --summary. */
const PAGE_ONLY = [
	"tagline",
	"author",
	"authorWebsite",
	"authorBlog",
	"repository",
	"pageUrl",
	"initial",
	"accent",
] as const;

/** Fails on a flag that the docs can't use, or a value they can't, in a project that has a page. */
function checkDocsFlags(options: AddSiteOptions): void {
	for (const key of PAGE_ONLY)
		if (options[key] !== undefined) throw errors.pageOnlyFlag(flagFor(key));
	checkReadmeFlags(options);
}

/** The values the first page of the docs needs. */
function docsNeeds(options: AddSiteOptions, config: ProjectConfig): Needs {
	return {
		"--name": options.name ?? textSetting(config, "name"),
		"--summary": options.summary ?? textSetting(config, "summary"),
	};
}

/** True when the plan wrote `file`, even over another one. */
function wrote(outcomes: Outcome[], file: string): boolean {
	return outcomes.some(
		({ file: planned, status }) =>
			planned.path === file && (status === "new" || status === "replace"),
	);
}

/**
 * Writes the first page of the docs, and saves docs_directory in bartleby.toml
 * so `build site` builds them. The docs go next to a project page, so a project
 * without one gets that too, as `add site` writes it. Prints how to write the
 * page, link to it, and see it.
 */
export async function addDocs(options: AddSiteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const directory = textSetting(config, "docs_directory") ?? DOCS_DIRECTORY;
	const file = path.resolve(ctx.cwd, directory, "index.md");
	const plan = new Plan(ctx.cwd);

	const hasPage = await exists(path.join(ctx.cwd, PAGE_FILE));
	let values: { name: string; summary: string };
	let page: Settings = {};
	if (hasPage) {
		checkDocsFlags(options);
		checkMissing(docsNeeds(options, config), ctx);
		const name = await nameValue(options.name, config, ctx.cwd, ctx);
		values = {
			name,
			summary: await summaryValue(options.summary, config, ctx),
		};
	} else {
		const site = await newSiteValues(options, config, ctx);
		values = site.readme;
		page = siteSettings(site);
		await planSite(plan, ctx.cwd, site);
	}
	const { name, summary } = values;
	plan.write(file, await render("site/docs.md.njk", { name, summary }));
	if (!hasPage) await planSiteIgnore(plan, ctx.cwd);
	const settings = { ...page, name, summary, docs_directory: directory };
	const saved = updateConfig(config, settings);
	plan.update(CONFIG_FILE, saved.contents, saved.changed);

	const outcomes = await runAddPlan(plan, options, ctx);
	if (options.dryRun) return;
	const steps: (Step | undefined)[] = [];
	if (!hasPage)
		steps.push(
			...(await siteSteps(config, page, saved.changed, outcomes, ctx)),
		);
	const wrotePage = wrote(outcomes, file);
	if (wrotePage)
		steps.push(report.docsNext(plan.display(file), name, !hasPage));
	// Running it again changes nothing, so there's nothing more to do.
	if (wrotePage || saved.changed.includes("docs_directory")) {
		const link = path.relative(path.join(ctx.cwd, PAGE_DIRECTORY), file);
		steps.push(
			report.linkDocs(pathToLink(link.split(path.sep).join("/"))),
			report.previewDocs,
		);
	}
	printSteps(steps, ctx);
}
