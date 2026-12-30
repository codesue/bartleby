import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { likelyName } from "../details.js";
import { PAGE_FILE, readIfExists } from "../files.js";
import { projectOffers, suggestedFlags } from "../inputs.js";
import { errors, report, suggestions } from "../messages.js";
import { type Outcome, runAddPlan, type WriteOptions } from "../plan.js";
import {
	detectRegistries,
	type Registry,
	savedRegistries,
} from "../registries.js";
import { parsePage } from "../site.js";
import { printSteps, type Step } from "../steps.js";
import {
	currentRange,
	PAGES_WORKFLOW,
	publishWorkflowRegistries,
} from "../workflows.js";
import { registriesValue, warnOtherPublishers } from "./add/github.js";
import { oldFontsStep } from "./add/styles.js";
import { missingPageSettings, pageSettings } from "./build/site.js";
import {
	planExisting,
	readWorkflow,
	usesRegistries,
	type Workflow,
} from "./existing.js";
import { lockStep } from "./lock.js";

/** The workflow with `range` in place of the one it runs, there and in the comment at the top. */
function setRange({ text, runs }: Workflow, range: string): string {
	return text
		.split("\n")
		.map((line) =>
			/bartleby/i.test(line) ? line.replaceAll(runs, range) : line,
		)
		.join("\n");
}

/**
 * The settings the project page needs and bartleby.toml doesn't have, from
 * questions. Outside a terminal, a missing one is an error.
 */
async function missingSettings(
	page: string,
	config: ProjectConfig,
	ctx: Context,
): Promise<Settings> {
	const { interactive, noInput } = ctx.prompter;
	const missing = missingPageSettings(config);
	const saved = textSetting(config, "name");
	const title =
		parsePage(page)?.title ?? saved ?? likelyName(ctx.cwd)?.value ?? "";
	if (!interactive && missing.length > 0) {
		const flags = missing.map((key) => `--${key.replaceAll("_", "-")}`);
		const offers = projectOffers({ name: title }, config, ctx.cwd);
		throw errors.missingPageSettings(
			CONFIG_FILE,
			missing,
			noInput,
			suggestions.settings(await suggestedFlags(flags, offers)),
		);
	}
	const values = await pageSettings(config, title, ctx);
	const settings: Settings = {
		tagline: values.tagline,
		author: values.author,
		author_website: values.authorWebsite,
		repository: values.repository,
		site_url: values.siteUrl,
		initial: values.icon.initial,
		accent: values.icon.accent.setting,
	};
	// Keep saved settings as they're written, such as an address with no slash
	// at the end.
	return Object.fromEntries(
		Object.entries(settings).filter(([key]) => !config.raw[key]),
	);
}

/**
 * Where the project is published: from bartleby.toml, a question if the
 * project has files that need it, or the project's own files. `answered` is
 * the answer to save, if there was a question.
 */
async function updateRegistries(
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<{ registries: Registry[]; answered?: Registry[] }> {
	const saved = savedRegistries(config);
	if (saved !== undefined) return { registries: saved };
	if (!(await usesRegistries(root)))
		return { registries: await detectRegistries(root) };
	const answered = await registriesValue(undefined, config, root, ctx);
	return { registries: answered, answered };
}

/** Reports that the Pages workflow stays as it is, because it runs a version or a tag instead of a range. */
function reportNoRange(
	{ runs }: Workflow,
	range: string,
	dryRun: boolean,
	ctx: Context,
): void {
	const lines = dryRun ? report.dryRun : report.done;
	ctx.stdout.write(`${lines.noRange(PAGES_WORKFLOW, runs, range)}\n`);
}

/** What to do after an update that changed something. */
async function updateSteps(
	root: string,
	workflow: Workflow | undefined,
	hasPage: boolean,
	outcomes: Outcome[],
): Promise<(Step | undefined)[]> {
	const movedFrom = workflow?.isOlder ? workflow.runs.slice(1) : undefined;
	const steps: (Step | undefined)[] = [
		report.updateNext(movedFrom),
		await lockStep(outcomes, root),
		await oldFontsStep(outcomes, root),
	];
	if (hasPage) steps.push(report.previewPage);
	steps.push(report.freshCopy);
	return steps;
}

/**
 * Moves a project to the running Bartleby: offers the current version of each
 * file it has from Bartleby, sets the range in the Pages workflow, and asks
 * for settings the project needs and hasn't saved. README.md, CHANGELOG.md,
 * site/index.md, and LICENSE are yours, so it never writes them. The only new
 * files it adds are fonts that a project's fonts.css uses.
 */
export async function updateProject(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const workflow = await readWorkflow(root, "update");
	const settings: Settings = {};
	const { registries, answered } = await updateRegistries(config, root, ctx);
	if (answered) settings.registries = answered;
	const plan = await planExisting(root, config, registries);

	// Only the range changes, so your own changes to the workflow stay.
	const range = currentRange();
	if (workflow?.hasRange)
		plan.edit(
			PAGES_WORKFLOW,
			workflow.isOlder ? setRange(workflow, range) : workflow.text,
			report.setsRange(range),
		);

	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	const hasPage = page !== undefined;
	if (hasPage)
		Object.assign(settings, await missingSettings(page, config, ctx));
	if (hasPage || answered) {
		const saved = updateConfig(config, settings);
		plan.update(CONFIG_FILE, saved.contents, saved.changed);
	}

	if (plan.files.length === 0 && !workflow) throw errors.nothingToUpdate();
	await warnOtherPublishers(root, await publishWorkflowRegistries(root), ctx);

	const outcomes = await runAddPlan(plan, options, ctx);
	if (workflow && !workflow.hasRange)
		reportNoRange(workflow, range, options.dryRun ?? false, ctx);
	const changed = outcomes.some(
		({ status }) =>
			status === "new" || status === "replace" || status === "update",
	);
	if (options.dryRun || !changed) return;
	printSteps(await updateSteps(root, workflow, hasPage, outcomes), ctx);
}
