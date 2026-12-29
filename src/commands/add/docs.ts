import path from "node:path";
import {
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { exists, PAGE_DIRECTORY, PAGE_FILE } from "../../files.js";
import { planSiteIgnore } from "../../gitignore.js";
import {
	checkMissing,
	flagFor,
	type Needs,
	projectOffers,
} from "../../inputs.js";
import { pathToLink } from "../../link-paths.js";
import { errors, report } from "../../messages.js";
import { type Outcome, Plan } from "../../plan.js";
import { printSteps, type Step } from "../../steps.js";
import { changeSettings } from "../change-settings.js";
import { docsDirectory, firstDocsPage, planDocs } from "../project-files.js";
import { checkReadmeFlags, nameValue, summaryValue } from "./readme.js";
import {
	type AddSiteOptions,
	newSiteValues,
	planSite,
	siteSettings,
	siteSteps,
	siteValues,
} from "./site.js";

/** The flags that only a new project page uses. The docs use the others, --name and --summary. */
const PAGE_ONLY = [
	"tagline",
	"author",
	"authorWebsite",
	"repository",
	"siteUrl",
	"initial",
	"accent",
] as const;

/** Fails on a flag that the docs can't use, or a value they can't, in a project that has a page. */
function checkDocsFlags(options: AddSiteOptions): void {
	for (const key of PAGE_ONLY)
		if (options[key] !== undefined) throw errors.pageOnlyFlag(flagFor(key));
	checkReadmeFlags(options);
}

/** What Bartleby needs to write the docs. */
export interface DocsValues {
	/** Where the docs go, relative to the project, as docs_directory saves it. */
	directory: string;
	name: string;
	summary: string;
}

/** The values the first page of the docs needs. */
function docsNeeds(options: AddSiteOptions, config: ProjectConfig): Needs {
	return {
		"--name": options.name ?? textSetting(config, "name"),
		"--summary": options.summary ?? textSetting(config, "summary"),
	};
}

/** What the first page of the docs needs, asking for a value that wasn't passed or saved. */
async function docsValues(
	options: AddSiteOptions,
	config: ProjectConfig,
	ctx: Context,
): Promise<DocsValues> {
	return {
		directory: docsDirectory(config),
		name: await nameValue(options.name, config, ctx.cwd, ctx),
		summary: await summaryValue(options.summary, config, ctx),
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
 * After a command adds the docs: how to write the first page, link to it, and
 * see it. `changed` names the settings just saved. `isFirst` is true when no
 * other step comes before these. Empty when the docs were already there.
 */
export function docsSteps(
	root: string,
	{ directory, name }: DocsValues,
	changed: string[],
	outcomes: Outcome[],
	isFirst: boolean,
): Step[] {
	const file = firstDocsPage(root, directory);
	const relative = (from: string) =>
		path.relative(from, file).split(path.sep).join("/");
	const steps: Step[] = [];
	const wrotePage = wrote(outcomes, file);
	if (wrotePage) steps.push(report.docsNext(relative(root), name, isFirst));
	// Running it again changes nothing, so there's nothing more to do.
	if (wrotePage || changed.includes("docs_directory")) {
		const link = relative(path.join(root, PAGE_DIRECTORY));
		steps.push(report.linkDocs(pathToLink(link)), report.previewDocs);
	}
	return steps;
}

/**
 * Writes the first page of the docs, and saves docs_directory in bartleby.toml
 * so `build site` builds them. The docs go next to a project page, so a project
 * without one gets that too, as `add site` writes it. Prints how to write the
 * page, link to it, and see it.
 */
export async function addDocs(options: AddSiteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const hasPage = await exists(path.join(ctx.cwd, PAGE_FILE));
	let docs: DocsValues;
	let page: Settings = {};
	let address = "";
	if (hasPage) {
		checkDocsFlags(options);
		await checkMissing(
			docsNeeds(options, config),
			ctx,
			projectOffers(options, config, ctx.cwd),
		);
		docs = await docsValues(options, config, ctx);
	} else {
		const site = await newSiteValues(options, config, ctx);
		const { name, summary } = site.readme;
		docs = { directory: docsDirectory(config), name, summary };
		page = siteSettings(site);
		address = site.siteUrl;
	}

	const { directory, name, summary } = docs;
	const { outcomes, changed } = await changeSettings(
		config,
		{ ...page, name, summary, docs_directory: directory },
		async (from, quiet) => {
			const plan = new Plan(ctx.cwd);
			if (!hasPage)
				await planSite(
					plan,
					ctx.cwd,
					await siteValues({}, from, ctx.cwd, quiet),
				);
			await planDocs(plan, ctx.cwd, await docsValues({}, from, quiet));
			if (!hasPage) await planSiteIgnore(plan, ctx.cwd);
			return plan;
		},
		options,
		ctx,
	);
	if (options.dryRun) return;
	const steps: (Step | undefined)[] = [];
	if (!hasPage)
		steps.push(
			...(await siteSteps(config, page, address, changed, outcomes, ctx)),
		);
	const isFirst = !steps.some(Boolean);
	steps.push(...docsSteps(ctx.cwd, docs, changed, outcomes, isFirst));
	printSteps(steps, ctx);
}
