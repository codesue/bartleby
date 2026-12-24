import path from "node:path";
import { CHANGELOG_FILE, hasUnreleased, readChangelog } from "../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
} from "../config.js";
import type { Context } from "../context.js";
import { measureChange } from "../diff.js";
import { BartlebyError, ProblemsFoundError } from "../errors.js";
import { PAGE_FILE, README_FILE, readBytes, readIfExists } from "../files.js";
import { pageIgnoredBy } from "../gitignore.js";
import { compareHeadings } from "../headings.js";
import { projectLicense } from "../license.js";
import { checks, errors, type Problem } from "../messages.js";
import { packageVersion } from "../paths.js";
import type { Plan } from "../plan.js";
import { NonInteractivePrompter } from "../prompter.js";
import { projectRegistries, REGISTRY_LABELS } from "../registries.js";
import { emptySections, parsePage } from "../site.js";
import { render } from "../templates.js";
import {
	currentRange,
	otherPublishers,
	PAGES_WORKFLOW,
	PUBLISH_WORKFLOW,
	publishWorkflowRegistries,
} from "../workflows.js";
import { missingPageSettings, pageSettings } from "./build/site.js";
import { fileDifferences, releaseProblems } from "./drift.js";
import { planExisting, readWorkflow, type Workflow } from "./existing.js";

/** The settings the page needs that are missing, or the first one it can't use. */
async function settingProblems(
	config: ProjectConfig,
	ctx: Context,
): Promise<Problem[]> {
	try {
		const missing = missingPageSettings(config);
		if (missing.length > 0)
			return [checks.missingSettings(CONFIG_FILE, missing)];
		const prompter = new NonInteractivePrompter();
		await pageSettings(config, "", { ...ctx, prompter });
		return [];
	} catch (error) {
		if (!(error instanceof BartlebyError)) throw error;
		return [{ what: `${error.what}: ${error.why}.`, fix: error.next }];
	}
}

/** What would stop the page from being built or published. */
async function pageProblems(
	root: string,
	page: string | undefined,
	workflow: Workflow | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<Problem[]> {
	if (page === undefined)
		return workflow ? [checks.noPage(PAGE_FILE, PAGES_WORKFLOW)] : [];
	const problems: Problem[] = [];
	if (!parsePage(page)) problems.push(checks.noTitle(PAGE_FILE));
	const ignoredBy = await pageIgnoredBy(root);
	if (ignoredBy.length > 0)
		problems.push(checks.pageIgnored(PAGE_FILE, ignoredBy));
	problems.push(...(await settingProblems(config, ctx)));
	return problems;
}

/** Each workflow that publishes to a registry that publish.yml publishes to as well. */
async function publisherProblems(root: string): Promise<Problem[]> {
	const ours = await publishWorkflowRegistries(root);
	const others = await otherPublishers(root, ours);
	return others.map(({ workflow, registries }) =>
		checks.otherPublisher(
			workflow,
			registries.map((registry) => REGISTRY_LABELS[registry].label),
			PUBLISH_WORKFLOW,
		),
	);
}

/** The planned files whose text isn't what's on disk, apart from line endings. */
async function differingFiles(plan: Plan): Promise<string[]> {
	const files: string[] = [];
	for (const { path: file, contents } of plan.files) {
		const shown = plan.display(file);
		const existing = await readBytes(file, shown);
		const next = Buffer.from(contents);
		if (existing.equals(next)) continue;
		const change = measureChange(existing, next);
		if (change === "binary" || change.added > 0 || change.removed > 0)
			files.push(shown);
	}
	return files;
}

/** The README's and page's sections with nothing in them yet, a line for each file. */
function unwrittenSections(files: Record<string, string | undefined>) {
	const lines: string[] = [];
	for (const [file, text] of Object.entries(files)) {
		const empty = emptySections(text ?? "");
		if (empty.length > 0) lines.push(checks.emptySections(file, empty));
	}
	return lines;
}

/** How the ## headings in the README and page differ from their templates. */
async function headingDifferences(
	root: string,
	readme: string | undefined,
	page: string | undefined,
	config: ProjectConfig,
): Promise<string[]> {
	const lines: string[] = [];
	const compare = (file: string, text: string, template: string) => {
		for (const { heading, called } of compareHeadings(text, template))
			lines.push(
				called === undefined
					? checks.missingSection(file, heading)
					: checks.renamedSection(file, called, heading),
			);
	};
	// Only the headings matter here, so the text can be anything.
	const text = {
		name: "",
		tagline: "",
		summary: "",
		author: "",
		blog: null,
		year: 0,
	};
	if (readme !== undefined) {
		const license = (await projectLicense(config, root)) ?? null;
		const template = await render("readme/README.md.njk", { ...text, license });
		compare(README_FILE, readme, template);
	}
	if (page !== undefined)
		compare(PAGE_FILE, page, await render("site/index.md.njk", text));
	return lines;
}

/**
 * Reports what's out of date or would stop another command, where the
 * project's own files don't agree, what's still to write, and how the project
 * differs from the running Bartleby. Only the first kind is a problem, which
 * makes the exit code 1. Writes nothing and asks nothing.
 */
export async function checkProject(ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const workflow = await readWorkflow(root, "check");
	const registries = await projectRegistries(config, root);
	const plan = await planExisting(root, config, registries);
	const page = await readIfExists(path.join(root, PAGE_FILE), PAGE_FILE);
	const isProject = config.text !== undefined || workflow || page !== undefined;
	if (!isProject && plan.files.length === 0) throw errors.nothingToCheck();

	const version = packageVersion();
	const problems: Problem[] = [];
	if (workflow?.isOlder)
		problems.push(checks.oldRange(PAGES_WORKFLOW, workflow.runs, version));
	problems.push(...(await pageProblems(root, page, workflow, config, ctx)));
	problems.push(...(await publisherProblems(root)));
	// A retired project's changelog ends with its Retired section.
	const retired = textSetting(config, "retired_on") !== undefined;
	const changelog = await readChangelog(root);
	if (changelog && !retired && !hasUnreleased(changelog))
		problems.push(checks.noUnreleased(CHANGELOG_FILE));
	// A retired project gets no new releases.
	if (!retired) problems.push(...(await releaseProblems(root, config)));

	const mismatches = await fileDifferences(root, config);

	const files = await differingFiles(plan);
	const differences = files.map((file) => checks.differentFile(file));
	if (workflow && !workflow.hasRange)
		differences.push(
			checks.noRange(PAGES_WORKFLOW, workflow.runs, currentRange()),
		);
	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	differences.push(...(await headingDifferences(root, readme, page, config)));
	const unwritten = unwrittenSections({
		[README_FILE]: readme,
		[PAGE_FILE]: page,
	});

	ctx.stdout.write(
		`${checks.report(problems, unwritten, mismatches, differences, files, version)}\n`,
	);
	if (problems.length > 0) throw new ProblemsFoundError();
}
