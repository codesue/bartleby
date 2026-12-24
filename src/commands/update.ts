import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { readIfExists } from "../files.js";
import { errors, report } from "../messages.js";
import { runPlan, type WriteOptions } from "../plan.js";
import { SettingsOnlyPrompter } from "../prompter.js";
import { detectRegistries, savedRegistries } from "../registries.js";
import { parsePage } from "../site.js";
import { publishWorkflowRegistries } from "../workflows.js";
import { changelogName } from "./add/changelog.js";
import { registriesValue, warnOtherPublishers } from "./add/github.js";
import { PAGES_WORKFLOW } from "./add/site.js";
import { PAGE_FILE, pageSettings } from "./build/site.js";
import {
	currentRange,
	planExisting,
	readWorkflow,
	usesRegistries,
	type Workflow,
} from "./existing.js";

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
	let { prompter } = ctx;
	if (!prompter.interactive) {
		const { noInput } = prompter;
		prompter = new SettingsOnlyPrompter((setting) =>
			errors.missingPageSetting(CONFIG_FILE, setting, noInput),
		);
	}
	const title = parsePage(page)?.title ?? changelogName(config);
	const values = await pageSettings(config, title, { ...ctx, prompter });
	const settings: Settings = {
		tagline: values.tagline,
		author: values.author,
		author_website: values.authorWebsite,
		repository: values.repository,
		page_url: values.pageUrl,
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
 * Moves a project to the running Bartleby: offers the current version of each
 * file it has from Bartleby, sets the range in the Pages workflow, and asks
 * for settings the project needs and hasn't saved. README.md, CHANGELOG.md,
 * site/index.md, and LICENSE are yours, so it never writes them, and it adds
 * no new files.
 */
export async function updateProject(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const workflow = await readWorkflow(root, "update");
	const settings: Settings = {};
	let registries = savedRegistries(config);
	if (registries === undefined && (await usesRegistries(root))) {
		registries = await registriesValue(undefined, config, root, ctx);
		settings.registries = registries;
	}
	registries ??= await detectRegistries(root);
	const plan = await planExisting(root, config, registries);

	// Only the range changes, so your own changes to the workflow stay.
	const range = currentRange();
	if (workflow?.hasRange)
		plan.edit(
			PAGES_WORKFLOW,
			workflow.isOlder ? setRange(workflow, range) : workflow.text,
			`runs Bartleby ${range}`,
		);

	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	if (page !== undefined)
		Object.assign(settings, await missingSettings(page, config, ctx));
	if (page !== undefined || settings.registries) {
		const saved = updateConfig(config, settings);
		plan.update(CONFIG_FILE, saved.contents, saved.changed);
	}

	if (plan.files.length === 0 && !workflow) throw errors.nothingToUpdate();
	await warnOtherPublishers(root, await publishWorkflowRegistries(root), ctx);

	const outcomes = await runPlan(
		plan,
		{ ...options, warnBeforeReplacing: true },
		ctx,
	);
	if (workflow && !workflow.hasRange) {
		const lines = options.dryRun ? report.dryRun : report.done;
		ctx.stdout.write(
			`${lines.noRange(PAGES_WORKFLOW, workflow.runs, range)}\n`,
		);
	}
	const changed = outcomes.some(
		({ status }) => status === "replace" || status === "update",
	);
	if (options.dryRun || !changed) return;
	const movedFrom = workflow?.isOlder ? workflow.runs.slice(1) : undefined;
	ctx.stdout.write(`${report.updateNext(movedFrom)}\n`);
	if (page !== undefined) ctx.stdout.write(`${report.previewPage}\n`);
	ctx.stdout.write(`${report.freshCopy}\n`);
}
