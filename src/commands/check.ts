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
import {
	exists,
	PAGE_FILE,
	README_FILE,
	readBytes,
	readIfExists,
} from "../files.js";
import { pageIgnoredBy } from "../gitignore.js";
import { compareHeadings } from "../headings.js";
import {
	type FileWarning,
	type IgnoredWarnings,
	readIgnored,
} from "../ignored.js";
import { projectLicense } from "../license.js";
import { checks, errors, type Problem } from "../messages.js";
import { packageVersion } from "../paths.js";
import type { Plan } from "../plan.js";
import { NonInteractivePrompter } from "../prompter.js";
import { projectRegistries, REGISTRY_LABELS } from "../registries.js";
import { emptySections, needsIntro, parsePage } from "../site.js";
import { render } from "../templates.js";
import {
	activeLines,
	currentRange,
	keepActionVersions,
	otherPublishers,
	PAGES_WORKFLOW,
	PUBLISH_WORKFLOW,
	publishWorkflowRegistries,
} from "../workflows.js";
import { pagesWorkflow } from "./add/site.js";
import { oldFonts } from "./add/styles.js";
import { missingPageSettings, pageSettings, readSite } from "./build/site.js";
import { fileDifferences, releaseProblems } from "./drift.js";
import {
	planExisting,
	readWorkflow,
	stylesDirectories,
	type Workflow,
} from "./existing.js";
import { SECURITY_FILE } from "./project-files.js";

/** An error that stops another command, as a problem to fix. */
function asProblem(error: BartlebyError): Problem {
	return { what: `${error.what}: ${error.why}.`, fix: error.next };
}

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
		return [asProblem(error)];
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

/** What check finds in the project page and the docs. */
interface SiteFindings {
	problems: Problem[];
	/** What's still to write in the docs, a line for each page. */
	unwritten: string[];
	differences: FileWarning[];
}

/**
 * What's wrong with the docs, and with the links in them and the project page,
 * found as the build finds them. Anything that stops the build is a problem. A
 * link to a page in the docs directory that isn't on the site is a difference.
 */
async function siteFindings(
	root: string,
	page: string | undefined,
	config: ProjectConfig,
): Promise<SiteFindings> {
	if (page === undefined)
		return { problems: [], unwritten: [], differences: [] };
	const repository = textSetting(config, "repository") ?? "";
	try {
		const { docs, docsProblems, docsPages, site } = await readSite(
			root,
			config,
			page,
			repository,
		);
		const untitled = docsPages.filter(({ page }) => !page.title);
		const problems = [
			...docsProblems.map(asProblem),
			...untitled.map(({ shown }) => asProblem(errors.noDocsTitle(shown))),
			...site.broken.map((link) => checks.brokenLink(link)),
		];
		const unwritten: string[] = [];
		for (const { shown, page } of docsPages) {
			// Only the first page starts with guidance for an introduction.
			const noIntro =
				docs !== undefined &&
				shown === docs.indexShown &&
				needsIntro(docs.index);
			if (noIntro || page.empty.length > 0)
				unwritten.push(checks.stillToWrite(shown, noIntro, page.empty));
		}
		// Until the contents are fixed, a page might only seem to be missing from them.
		if (!docs || docsProblems.length > 0)
			return { problems, unwritten, differences: [] };
		const differences = site.notOnSite.map((link) =>
			checks.linkNotOnSite(link, docs.indexShown),
		);
		return { problems, unwritten, differences };
	} catch (error) {
		if (!(error instanceof BartlebyError)) throw error;
		return { problems: [asProblem(error)], unwritten: [], differences: [] };
	}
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

/** True if two files differ in more than their line endings. */
function differs(existing: Buffer, next: Buffer): boolean {
	if (existing.equals(next)) return false;
	const change = measureChange(existing, next);
	return change === "binary" || change.added > 0 || change.removed > 0;
}

/** The planned files whose text isn't what's on disk. fontDifferences covers the missing ones. */
async function differingFiles(plan: Plan): Promise<string[]> {
	const files: string[] = [];
	for (const { path: file, contents } of plan.files) {
		if (!(await exists(file))) continue;
		const shown = plan.display(file);
		const existing = await readBytes(file, shown);
		if (differs(existing, Buffer.from(contents))) files.push(shown);
	}
	return files;
}

/**
 * The fonts that each fonts.css uses and the project doesn't have, and the ones
 * from an earlier Bartleby that it no longer uses. A fonts.css that isn't
 * Bartleby's might use other fonts, so only the second kind counts for it.
 */
async function fontDifferences(
	root: string,
	config: ProjectConfig,
	plan: Plan,
): Promise<FileWarning[]> {
	const differences: FileWarning[] = [];
	for (const directory of await stylesDirectories(root, config)) {
		const file = path.join(directory, "fonts.css");
		const shown = plan.display(file);
		const text = await readIfExists(file, shown);
		if (text === undefined) continue;
		const planned = plan.files.find((other) => other.path === file);
		const isOurs =
			planned && !differs(Buffer.from(text), Buffer.from(planned.contents));
		if (isOurs)
			for (const font of plan.files)
				if (font.kind === "file" && font.neededBy === file)
					differences.push(checks.missingFont(plan.display(font.path), shown));
		const unused = await oldFonts(directory, text);
		if (unused.length === 0) continue;
		const fonts = plan.display(path.join(directory, "fonts"));
		const names = unused.map((font) => path.basename(font));
		differences.push(checks.unusedFonts(fonts, shown, names));
	}
	return differences;
}

/**
 * A Pages workflow without the version of Bartleby it runs, there and in the
 * comment at the top. `runs` can be a name, such as latest.
 */
function withoutVersion(workflow: string, runs: string): string {
	return workflow
		.split("\n")
		.map((line) => {
			if (!/bartleby/i.test(line)) return line;
			return line.replace(/\^?\d+\.\d+\.\d+[\w.+-]*/g, "").replaceAll(runs, "");
		})
		.join("\n");
}

/**
 * True if the Pages workflow differs from Bartleby's in more than the version
 * of Bartleby it runs, which check reports separately, and the versions of
 * its actions.
 */
async function workflowDiffers({ text, runs }: Workflow): Promise<boolean> {
	const ours = keepActionVersions(await pagesWorkflow(), text);
	return differs(
		Buffer.from(withoutVersion(text, runs)),
		Buffer.from(withoutVersion(ours, runs)),
	);
}

/**
 * Why check can't compare a Pages workflow that readWorkflow finds no version
 * of Bartleby in. Undefined if the project has no Pages workflow.
 */
async function notCompared(root: string): Promise<FileWarning | undefined> {
	const file = path.join(root, PAGES_WORKFLOW);
	const text = await readIfExists(file, PAGES_WORKFLOW);
	if (text === undefined) return undefined;
	const runsBartleby = activeLines(text).some((line) =>
		/\bbartleby build site\b/.test(line),
	);
	if (runsBartleby) return checks.noVersion(PAGES_WORKFLOW);
	return checks.notBartleby(PAGES_WORKFLOW);
}

/** What's still to write in the README and page, a line for each file. The README has the tagline under its title. */
function stillToWrite(readme = "", page = "", tagline = ""): string[] {
	const lines: string[] = [];
	const add = (file: string, noIntro: boolean, empty: string[]) => {
		if (noIntro || empty.length > 0)
			lines.push(checks.stillToWrite(file, noIntro, empty));
	};
	add(README_FILE, needsIntro(readme, tagline), emptySections(readme));
	add(PAGE_FILE, needsIntro(page), emptySections(page));
	return lines;
}

/**
 * True if the security policy still has the question that Bartleby's template
 * asks. It misses a question from a version with different wording.
 */
async function hasSecurityQuestion(root: string): Promise<boolean> {
	const file = path.join(root, SECURITY_FILE);
	const policy = await readIfExists(file, SECURITY_FILE);
	if (policy === undefined) return false;
	const template = await render(`repo/${SECURITY_FILE}.njk`, {
		repository: "",
	});
	const [question] = /<!--[\s\S]*?-->/.exec(template) ?? [];
	return question !== undefined && policy.includes(question);
}

/** How the ## headings in the README and page differ from their templates. */
async function headingDifferences(
	root: string,
	readme: string | undefined,
	page: string | undefined,
	config: ProjectConfig,
): Promise<FileWarning[]> {
	const lines: FileWarning[] = [];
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
		author: "",
		github: null,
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

/** Everything that would stop another command. `site` is what siteFindings found. */
async function findProblems(
	root: string,
	page: string | undefined,
	workflow: Workflow | undefined,
	site: SiteFindings,
	config: ProjectConfig,
	ctx: Context,
): Promise<Problem[]> {
	const problems: Problem[] = [];
	if (workflow?.isOlder)
		problems.push(
			checks.oldRange(PAGES_WORKFLOW, workflow.runs, packageVersion()),
		);
	problems.push(...(await pageProblems(root, page, workflow, config, ctx)));
	problems.push(...site.problems);
	problems.push(...(await publisherProblems(root)));
	// A retired project's changelog ends with its Retired section.
	const retired = textSetting(config, "retired_on") !== undefined;
	const changelog = await readChangelog(root);
	if (changelog && !retired && !hasUnreleased(changelog))
		problems.push(checks.noUnreleased(CHANGELOG_FILE));
	// A retired project gets no new releases.
	if (!retired) problems.push(...(await releaseProblems(root, config)));
	return problems;
}

/** Differences from Bartleby that the project doesn't ignore, and how to compare them. */
interface Differences {
	differences: FileWarning[];
	comparisons: string[];
}

/** The planned files that aren't the same as the project's. */
async function plannedDifferences(
	plan: Plan,
	ignored: IgnoredWarnings,
	inTerminal: boolean,
): Promise<Differences> {
	const files = await differingFiles(plan);
	const differences = ignored.keep(
		files.map((file) => checks.differentFile(file)),
	);
	if (differences.length === 0) return { differences, comparisons: [] };
	const compare = checks.compareFiles(
		differences.map(({ file }) => file),
		inTerminal,
	);
	return { differences, comparisons: [compare] };
}

/** How the Pages workflow differs from Bartleby's, or why check can't compare it. */
async function workflowDifferences(
	root: string,
	workflow: Workflow | undefined,
	page: string | undefined,
	ignored: IgnoredWarnings,
	inTerminal: boolean,
): Promise<Differences> {
	if (!workflow) {
		// With no page, the workflow might publish something that isn't Bartleby's.
		if (page === undefined) return { differences: [], comparisons: [] };
		const reason = await notCompared(root);
		const differences = reason ? ignored.keep([reason]) : [];
		return { differences, comparisons: [] };
	}
	const differences: FileWarning[] = [];
	const comparisons: string[] = [];
	// With no page, there's already a problem, with add site as the fix.
	if (page !== undefined && (await workflowDiffers(workflow))) {
		differences.push(...ignored.keep([checks.differentFile(PAGES_WORKFLOW)]));
		if (differences.length > 0)
			comparisons.push(
				checks.compareWorkflow(PAGES_WORKFLOW, PAGE_FILE, inTerminal),
			);
	}
	if (!workflow.hasRange)
		differences.push(
			...ignored.keep([
				checks.noRange(PAGES_WORKFLOW, workflow.runs, currentRange()),
			]),
		);
	return { differences, comparisons };
}

/**
 * Reports what's out of date or would stop another command, where the
 * project's own files don't agree, what's still to write, and how the project
 * differs from the running Bartleby. Only the first kind is a problem, which
 * makes the exit code 1. Leaves out the differences that bartleby.toml
 * ignores, and prints how many. Writes nothing and asks nothing.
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

	const ignored = readIgnored(config, ctx);
	const site = await siteFindings(root, page, config);
	const problems = await findProblems(root, page, workflow, site, config, ctx);
	// The summary lists the ignored warnings in the order that keep counts them.
	const mismatches = ignored.keep([
		...(await fileDifferences(root, config)),
		...site.differences,
	]);
	const inTerminal = ctx.prompter.interactive;
	const planned = await plannedDifferences(plan, ignored, inTerminal);
	const pages = await workflowDifferences(
		root,
		workflow,
		page,
		ignored,
		inTerminal,
	);
	const readme = await readIfExists(path.join(root, README_FILE), README_FILE);
	const differences = [
		...planned.differences,
		...ignored.keep(await fontDifferences(root, config, plan)),
		...pages.differences,
		...ignored.keep(await headingDifferences(root, readme, page, config)),
	];
	const summary = ignored.summary();

	const version = packageVersion();
	const found = problems.length + mismatches.length + differences.length;
	const hasFiles =
		plan.files.length > 0 ||
		workflow !== undefined ||
		page !== undefined ||
		readme !== undefined;
	if (found === 0 && summary === undefined && !hasFiles) {
		ctx.stdout.write(`${checks.noFiles(version)}\n`);
		return;
	}
	const unwritten = stillToWrite(readme, page, textSetting(config, "tagline"));
	unwritten.push(...site.unwritten);
	if (await hasSecurityQuestion(root))
		unwritten.push(checks.unansweredSecurity(SECURITY_FILE));
	const comparisons = [...planned.comparisons, ...pages.comparisons];
	ctx.stdout.write(
		`${checks.report(problems, unwritten, mismatches, differences, comparisons, summary, version)}\n`,
	);
	if (problems.length > 0) throw new ProblemsFoundError();
}
