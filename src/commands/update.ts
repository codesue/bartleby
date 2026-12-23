import { stat } from "node:fs/promises";
import path from "node:path";
import { CHANGELOG_FILE } from "../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { readIfExists } from "../files.js";
import { projectLicense } from "../license.js";
import { errors, report } from "../messages.js";
import { packageVersion } from "../paths.js";
import { Plan, runPlan, type WriteOptions } from "../plan.js";
import { SettingsOnlyPrompter } from "../prompter.js";
import { detectRegistries, savedRegistries } from "../registries.js";
import { caretRange, parseVersion, type Version } from "../semver.js";
import { parsePage } from "../site.js";
import { changelogName, planChangelog } from "./add/changelog.js";
import { planGithub } from "./add/github.js";
import { bartlebyVersion, PAGES_WORKFLOW } from "./add/site.js";
import { planStyles } from "./add/styles.js";
import { PAGE_FILE, pageSettings } from "./build/site.js";

/** Where add styles writes: public/, styles/, or the top folder, which 0.2.0 used. */
const STYLES_FOLDERS = ["public", "styles", "."];

const exists = async (file: string) =>
	(await stat(file).catch(() => undefined)) !== undefined;

/** Adds each file of `part` that the project already has to `plan`. */
async function keepExisting(plan: Plan, part: Plan): Promise<void> {
	for (const file of part.files) {
		// The changelog is yours, so update never offers to replace it.
		if (path.basename(file.path) === CHANGELOG_FILE) continue;
		if (await exists(file.path)) plan.write(file.path, file.contents);
	}
}

/** What the Pages workflow runs, as in npx @codesue/bartleby@^0.2.0 build site. */
interface Workflow {
	text: string;
	/** The version or range after the package's name, such as ^0.2.0. */
	runs: string;
	/** The version in `runs`, or undefined if it names a tag such as latest. */
	version: Version | undefined;
}

/** The project's Pages workflow, or undefined if it has none that runs a version of Bartleby. */
async function readWorkflow(root: string): Promise<Workflow | undefined> {
	const text = await readIfExists(
		path.join(root, PAGES_WORKFLOW),
		PAGES_WORKFLOW,
	);
	const runs = text && /@codesue\/bartleby@([^\s"']+)/.exec(text)?.[1];
	if (!runs) return undefined;
	return { text, runs, version: parseVersion(runs.replace(/^\^/, "")) };
}

/** Negative when `a` is of an earlier minor version than `b`, 0 when they share one. */
const compareMinors = (a: Version, b: Version) =>
	a.major - b.major || a.minor - b.minor;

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
		url: values.url,
		initial: values.icon.initial,
		accent: values.icon.accent.setting,
	};
	// Keep saved settings as they're written, such as an address with no slash at the end.
	return Object.fromEntries(
		Object.entries(settings).filter(([key]) => !config.raw[key]),
	);
}

/**
 * Moves a project to the running Bartleby: offers the current version of each
 * file it has from Bartleby, sets the range in the Pages workflow, and asks
 * for settings the page needs. README.md, CHANGELOG.md, site/index.md, and
 * LICENSE are yours, so it never writes them, and it adds no new files.
 */
export async function updateProject(options: WriteOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const running = bartlebyVersion();
	const workflow = await readWorkflow(root);
	if (workflow?.version && compareMinors(workflow.version, running) > 0)
		throw errors.projectIsNewer(workflow.runs, packageVersion());

	const plan = new Plan(root);
	const registries = savedRegistries(config) ?? (await detectRegistries(root));
	const name = changelogName(config);
	const license = await projectLicense(config, root);
	await keepExisting(
		plan,
		await planChangelog(new Plan(root), root, name, registries),
	);
	await keepExisting(
		plan,
		await planGithub(new Plan(root), root, registries, license),
	);

	// Only the range changes, so your own changes to the workflow stay.
	const range = caretRange(running);
	const hasRange = workflow?.runs.startsWith("^") ?? false;
	let movedFrom: string | undefined;
	if (workflow?.version && hasRange) {
		const isOlder = compareMinors(workflow.version, running) < 0;
		if (isOlder) movedFrom = workflow.runs.slice(1);
		plan.edit(
			PAGES_WORKFLOW,
			isOlder ? setRange(workflow, range) : workflow.text,
			`runs Bartleby ${range}`,
		);
	}

	for (const folder of STYLES_FOLDERS)
		if (await exists(path.join(root, folder, "bartleby.css")))
			await keepExisting(plan, await planStyles(new Plan(root), folder));

	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	if (page !== undefined) {
		const settings = updateConfig(
			config,
			await missingSettings(page, config, ctx),
		);
		plan.update(CONFIG_FILE, settings.contents, settings.changed);
	}

	if (plan.files.length === 0 && !workflow) throw errors.nothingToUpdate(root);

	const outcomes = await runPlan(
		plan,
		{ ...options, warnBeforeReplacing: true },
		ctx,
	);
	if (workflow && !hasRange) {
		const lines = options.dryRun ? report.dryRun : report.done;
		ctx.stdout.write(`${lines.noRange(PAGES_WORKFLOW, workflow.runs)}\n`);
	}
	const changed = outcomes.some(
		({ status }) => status === "replace" || status === "update",
	);
	if (options.dryRun || !changed) return;
	ctx.stdout.write(`${report.updateNext(movedFrom)}\n`);
	if (page !== undefined) ctx.stdout.write(`${report.previewPage}\n`);
	ctx.stdout.write(`${report.freshCopy}\n`);
}
