import { stat } from "node:fs/promises";
import path from "node:path";
import { CHANGELOG_FILE } from "../changelog.js";
import { type ProjectConfig, readProjectConfig } from "../config.js";
import type { Context } from "../context.js";
import {
	type NamedLicense,
	type ProjectDetails,
	projectDetails,
} from "../details.js";
import { exists, PAGE_DIRECTORY, PAGE_FILE, README_FILE } from "../files.js";
import { readGit } from "../git.js";
import { pageIgnoredBy, planSiteIgnore } from "../gitignore.js";
import { checkMissing, projectOffers } from "../inputs.js";
import {
	type KnownLicense,
	licenseByName,
	licenseInFile,
	projectLicense,
} from "../license.js";
import { errors, questions, report, warnings } from "../messages.js";
import { type Outcome, Plan } from "../plan.js";
import { finishSetup, type Step } from "../steps.js";
import { PAGES_WORKFLOW } from "../workflows.js";
import { docsSteps } from "./add/docs.js";
import { warnOtherPublishers, wroteNewPublishWorkflow } from "./add/github.js";
import type { ReadmeValues } from "./add/readme.js";
import { warnSiteValues } from "./add/site.js";
import { changeSettings } from "./change-settings.js";
import {
	type Adding,
	CHOICES,
	type Choice,
	checkValues,
	gapBeforeQuestion,
	type InitOptions,
	type InitValues,
	initNeeds,
	initValues,
	type Licenses,
	parseChoices,
	planChosen,
	questionFlags,
	withPage,
} from "./choices.js";
import { lockStep } from "./lock.js";
import {
	deletedWorkflow,
	publishSteps,
	reportLeftOut,
	restoreStep,
	workflowSteps,
	wroteNewWorkflow,
} from "./pages.js";
import {
	docsDirectory,
	GITHUB_FILES,
	RELEASING_FILE,
} from "./project-files.js";
import {
	detailsStep,
	existingProjectSteps,
	type RepositoryDetails,
	reportingStep,
	repositoryDetails,
} from "./repository.js";
import { isEmpty, startProject } from "./start.js";

/**
 * The files each choice writes. The docs have none here, because docs_directory
 * sets where they go, and `check` doesn't compare them.
 */
const FILES: Record<Choice, string[]> = {
	readme: [README_FILE],
	changelog: [CHANGELOG_FILE, RELEASING_FILE],
	github: GITHUB_FILES.map((file) => `.github/${file}`),
	site: [PAGE_FILE, PAGES_WORKFLOW],
	docs: [],
};

/** The file that shows which license the project has, for each choice with one. */
const MENTIONS_LICENSE = {
	readme: README_FILE,
	github: ".github/PULL_REQUEST_TEMPLATE.md",
} satisfies Partial<Record<Choice, string>>;

/** How many of a choice's files the project already has. */
async function countExisting(root: string, choice: Choice): Promise<number> {
	const found = await Promise.all(
		FILES[choice].map((file) => exists(path.join(root, file))),
	);
	return found.filter(Boolean).length;
}

/** Why the project page starts without a tick: another tool might use site/. */
async function reasonNoSite(root: string): Promise<string | undefined> {
	const reasons = questions.notTicked;
	if ((await pageIgnoredBy(root)).length > 0) return reasons.siteIgnored;
	if (await exists(path.join(root, PAGE_DIRECTORY)))
		return reasons.directoryExists(PAGE_DIRECTORY);
	return undefined;
}

/**
 * Why the docs start without a tick: another tool might use their directory,
 * or they'd add a project page that starts without one.
 */
async function reasonNoDocs(
	root: string,
	config: ProjectConfig,
): Promise<string | undefined> {
	const reasons = questions.notTicked;
	const directory = docsDirectory(config);
	if (await exists(path.resolve(root, directory)))
		return reasons.directoryExists(directory);
	if (await exists(path.join(root, PAGE_FILE))) return undefined;
	const noSite = await reasonNoSite(root);
	return noSite && reasons.docsNeedPage(noSite);
}

/**
 * Why a choice starts without a tick, or undefined if it starts with one: the
 * project has all its files, or another tool might use its directory.
 */
async function reasonNotTicked(
	root: string,
	config: ProjectConfig,
	choice: Choice,
): Promise<string | undefined> {
	if (choice === "site") return reasonNoSite(root);
	if (choice === "docs") return reasonNoDocs(root, config);
	const count = await countExisting(root, choice);
	if (count < FILES[choice].length) return undefined;
	return questions.notTicked[choice];
}

/** What to add: from --add, or from a question that starts with what's missing ticked. */
async function chooseWhat(
	flag: string | undefined,
	root: string,
	config: ProjectConfig,
	ctx: Context,
): Promise<Choice[]> {
	if (flag !== undefined) return parseChoices(flag);
	const options = [];
	const ticked: Choice[] = [];
	for (const value of CHOICES) {
		const { label, hint } = questions.addChoices[value];
		const reason = await reasonNotTicked(root, config, value);
		if (reason === undefined) {
			// Few projects start with docs, so you tick them yourself.
			if (value !== "docs") ticked.push(value);
			options.push({ value, label, hint });
		} else {
			// A terminal shows a hint only once an option is ticked or in focus.
			options.push({ value, label: `${label} (${reason})` });
		}
	}
	await checkMissing({ "--add": undefined }, ctx, {
		"--add": () => {
			if (ticked.length === 0) return undefined;
			return { value: ticked.join(","), from: "what the project is missing" };
		},
	});
	const answer = await ctx.prompter.multiselect<Choice>({
		message: questions.add,
		flag: "--add",
		options,
		initialValues: ticked,
	});
	ctx.prompter.endSteps();
	return CHOICES.filter((choice) => answer.includes(choice));
}

/** Fails if --license names another license than the project's license file has. */
async function checkLicenseFlag(root: string, license: KnownLicense) {
	const existing = await licenseInFile(root);
	if (existing && existing.title !== license.title)
		throw errors.licenseExists(license.title, existing.file);
}

/**
 * Asks whether to add the license that package.json or pyproject.toml names,
 * for a project with no license file.
 */
async function offerLicense(
	{ file, name }: NamedLicense,
	license: KnownLicense,
	ctx: Context,
): Promise<KnownLicense | undefined> {
	const answer = await ctx.prompter.choose({
		message: questions.license(file, name),
		options: [
			{ value: "no", label: questions.licenseChoices.no },
			{ value: "yes", label: questions.licenseChoices.yes(license.title) },
		],
		initialValue: "no",
	});
	return answer === "yes" ? license : undefined;
}

/** Asks whether to go on without a license file, when Bartleby doesn't have the license's text. */
async function continueUnlicensed(
	{ file, name }: NamedLicense,
	ctx: Context,
): Promise<boolean> {
	const { no, yes } = questions.noLicenseFileChoices;
	const answer = await ctx.prompter.choose({
		message: questions.noLicenseFile(file, name),
		options: [
			{ value: "no", label: no },
			{ value: "yes", label: yes },
		],
		initialValue: "no",
	});
	return answer === "yes";
}

/**
 * Warns that the project's files name a license it has no file for, when
 * Bartleby couldn't ask and a file it wrote has a note that there's no license.
 */
function warnNoLicenseFile(
	{ file, name }: NamedLicense,
	outcomes: Outcome[],
	dryRun: boolean,
	ctx: Context,
): void {
	const unlicensed: string[] = [];
	const add: string[] = [];
	for (const [choice, mentions] of Object.entries(MENTIONS_LICENSE)) {
		const outcome = outcomes.find(({ display }) => display === mentions);
		if (!outcome || outcome.status.startsWith("skip")) continue;
		unlicensed.push(mentions);
		add.push(choice);
	}
	if (unlicensed.length === 0) return;
	const id = licenseByName(name)?.id;
	let rerun: string | undefined;
	if (!dryRun)
		rerun = `bartleby init --add ${add.join(",")}${id ? ` --license ${id}` : ""} --force`;
	ctx.stderr.write(
		`${warnings.noLicenseFile(file, name, unlicensed, id, rerun)}\n`,
	);
}

/** True if the project keeps a file of its own where Bartleby has one too. */
async function keepsOwnFiles(
	root: string,
	chosen: Choice[],
	skipped: boolean,
): Promise<boolean> {
	if (skipped) return true;
	for (const choice of CHOICES)
		if (!chosen.includes(choice) && (await countExisting(root, choice)) > 0)
			return true;
	return false;
}

/** Warns if .gitignore leaves the project page out of git. */
async function warnPageIgnored(root: string, ctx: Context): Promise<void> {
	const ignoredBy = await pageIgnoredBy(root);
	if (ignoredBy.length > 0)
		ctx.stderr.write(
			`${warnings.pageIgnored(ignoredBy)}\n${gapBeforeQuestion(ctx)}`,
		);
}

/**
 * Works out the project's license. Asks about one that package.json or
 * pyproject.toml names with no file for it, if a file being added shows
 * which license the project has. Undefined if you choose to add a license file first.
 */
async function chooseLicenses(
	fromFlag: KnownLicense | undefined,
	chosen: Choice[],
	details: ProjectDetails,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<Licenses | undefined> {
	const existing = await projectLicense(config, root);
	const mentionsLicense =
		chosen.includes("readme") || chosen.includes("github");
	const hasLicense = Boolean(fromFlag || existing);
	const named = mentionsLicense && !hasLicense ? details.license : undefined;
	let added = fromFlag;
	if (named && ctx.prompter.interactive) {
		const known = licenseByName(named.name);
		if (known) added = await offerLicense(named, known, ctx);
		else if (!(await continueUnlicensed(named, ctx))) return undefined;
	}
	let toWrite: KnownLicense | undefined;
	if (!(await licenseInFile(root))) toWrite = added;
	return { added, toWrite, named };
}

/**
 * Plans everything to write except bartleby.toml. `leavesOutWorkflow` is true
 * if someone deleted the Pages workflow.
 */
async function planInit(
	adding: Adding,
	leavesOutWorkflow: boolean,
	ctx: Context,
): Promise<Plan> {
	const { root, config } = adding;
	const values = await initValues(adding, ctx);
	const license = await projectLicense(config, root);
	const plan = new Plan(root);
	await planChosen(plan, adding, values, license, leavesOutWorkflow, ctx);
	if (values.site) await planSiteIgnore(plan, root);
	return plan;
}

/** What init did. */
interface InitResult {
	/** The settings that are new or changed in bartleby.toml. */
	changed: string[];
	/** True if someone deleted the Pages workflow, so init left it out. */
	leavesOut: boolean;
	outcomes: Outcome[];
}

/** True if init wrote any of the project's files, or might after a dry run. */
function changedFiles(outcomes: Outcome[]): boolean {
	return outcomes.some(
		({ status }) => status !== "unchanged" && !status.startsWith("skip"),
	);
}

/**
 * The steps before the others: commit what init changed, or start a git
 * repository, then set up the project on GitHub.
 */
async function firstSteps(
	{ root, config }: Adding,
	readme: ReadmeValues | undefined,
	github: RepositoryDetails | undefined,
	{ changed, outcomes }: InitResult,
): Promise<Step[]> {
	const isInGit = (await readGit(root)) !== undefined;
	// With no git repository, the steps for GitHub already start with one.
	if (!isInGit && !github) return [report.startRepository];
	const afterCommit = isInGit && changedFiles(outcomes);
	let onGithub: (Step | undefined)[] = [];
	if (github)
		onGithub = await existingProjectSteps(github, changed, root, afterCommit);
	else if (readme)
		onGithub = [
			await detailsStep(
				config,
				{ tagline: readme.tagline },
				changed,
				afterCommit ? "Then" : "Next",
				root,
			),
		];
	const steps = onGithub.filter((step) => step !== undefined);
	if (afterCommit) return [report.commitChanges, ...steps];
	return steps;
}

/**
 * What to do after init: commit, set up the project on GitHub, write the docs,
 * publish the page, and check the files the project kept. `github` is undefined
 * unless the project is on GitHub and init is adding something that uses it.
 */
async function initSteps(
	adding: Adding,
	{ readme, site, docs, registries }: InitValues,
	github: RepositoryDetails | undefined,
	result: InitResult,
): Promise<Step[]> {
	const { root, config, chosen } = adding;
	const { changed, leavesOut, outcomes } = result;
	const steps: (Step | undefined)[] = [];
	const isOnGithub = github !== undefined;
	if (site)
		steps.push(
			...(await workflowSteps(site.siteUrl, isOnGithub, outcomes, root)),
		);
	else if (isOnGithub) steps.push(await lockStep(outcomes, root));
	const forDocs = docs ? docsSteps(root, docs, changed, outcomes, false) : [];
	steps.push(...forDocs);
	// The steps for the docs end with how to preview both.
	const newPage = site !== undefined && wroteNewWorkflow(outcomes, root);
	if (newPage && forDocs.length === 0) steps.push(report.previewPage);
	if (site)
		steps.push(...(await publishSteps(config, site.siteUrl, outcomes, root)));
	if (site && leavesOut) steps.push(restoreStep(site.repository));
	if (chosen.includes("github") && wroteNewPublishWorkflow(outcomes, root))
		steps.push(report.publishNext(registries));
	if (github) steps.push(reportingStep(github, outcomes, root));
	const skipped = outcomes.some(({ status }) => status.startsWith("skip"));
	if (await keepsOwnFiles(root, chosen, skipped)) steps.push(report.checkNext);
	const others = steps.filter((step) => step !== undefined);
	const first = await firstSteps(adding, readme, github, result);
	return [...first, ...others];
}

/**
 * Adds Bartleby to an existing project: any of the README, changelog, GitHub
 * files, project page, and docs, with bartleby.toml. Its questions offer what it
 * finds in the project's files, and it asks them all before it writes anything.
 */
async function addToProject(options: InitOptions, ctx: Context): Promise<void> {
	const root = ctx.cwd;
	const config: ProjectConfig = await readProjectConfig(root);
	const fromFlag = await checkValues(options);
	if (fromFlag) await checkLicenseFlag(root, fromFlag);
	const picked = await chooseWhat(options.add, root, config, ctx);
	if (picked.length === 0) {
		ctx.stdout.write(`${report.nothingChosen}\n`);
		return;
	}
	const chosen = await withPage(picked, options, root, ctx);
	const addsSite = chosen.includes("site");
	const addsGithub = chosen.includes("github");
	if (addsSite) await warnPageIgnored(root, ctx);

	const details = await projectDetails(root);
	const licenses = await chooseLicenses(
		fromFlag,
		chosen,
		details,
		config,
		root,
		ctx,
	);
	if (!licenses) {
		ctx.stdout.write(`${report.licenseFirst}\n`);
		return;
	}
	await checkMissing(
		initNeeds(options, config, chosen, licenses.toWrite !== undefined),
		ctx,
		projectOffers(options, config, root, details),
	);

	const adding = { root, config, options, chosen, details, licenses };
	ctx.prompter.startSteps(questionFlags(adding));
	const values = await initValues(adding, ctx);
	ctx.prompter.endSteps();
	const { settings, registries } = values;
	if (values.site) await warnSiteValues(values.site, options, ctx);
	const github =
		addsGithub || addsSite ? repositoryDetails(config, settings) : undefined;
	const { site } = values;
	const leavesOut =
		site !== undefined && (await deletedWorkflow(config, site.siteUrl, root));
	const { outcomes, changed } = await changeSettings(
		config,
		settings,
		(from, quiet) =>
			planInit(
				{ ...adding, config: from, options: {}, details: {} },
				leavesOut,
				quiet,
			),
		options,
		ctx,
	);
	if (addsGithub) await warnOtherPublishers(root, registries, ctx);

	const dryRun = options.dryRun ?? false;
	if (leavesOut) reportLeftOut(dryRun, ctx);
	if (licenses.named && !ctx.prompter.interactive)
		warnNoLicenseFile(licenses.named, outcomes, dryRun, ctx);
	const result = { changed, leavesOut, outcomes };
	const steps = await initSteps(adding, values, github, result);
	const setup = { root, command: "bartleby init" };
	await finishSetup(steps, setup, { dryRun }, ctx);
}

/** The project's directory, from the path, or else the current directory. */
async function projectRoot(
	argument: string | undefined,
	ctx: Context,
): Promise<string> {
	if (argument === undefined) return ctx.cwd;
	// An empty path would be the current directory, which you'd name with ".".
	if (!argument.trim()) throw errors.invalidPath(argument);
	const root = path.resolve(ctx.cwd, argument);
	const info = await stat(root).catch(() => undefined);
	if (info && !info.isDirectory()) throw errors.directoryIsFile(argument);
	return root;
}

/** Asks whether to add Bartleby to the project in `shown`. Outside a terminal, it's an error. */
async function confirmDirectory(shown: string, ctx: Context): Promise<boolean> {
	if (!ctx.prompter.interactive) throw errors.directoryNotEmpty(shown);
	const { no, yes } = questions.addToProjectChoices;
	const answer = await ctx.prompter.choose({
		message: questions.addToProject(shown),
		options: [
			{ value: "no", label: no },
			{ value: "yes", label: yes },
		],
		initialValue: "no",
	});
	ctx.prompter.endSteps();
	return answer === "yes";
}

/**
 * Sets up Bartleby in the directory at the path, or in the current one. In an
 * empty directory, or one that doesn't exist yet, it starts a project. In any
 * other, it adds to the project there. It asks first if you passed the path to
 * a directory with files in it, because you might have expected a new one.
 */
export async function init(
	directory: string | undefined,
	options: InitOptions,
	ctx: Context,
): Promise<void> {
	const root = await projectRoot(directory, ctx);
	if (await isEmpty(root)) {
		await startProject(root, options, ctx);
		return;
	}
	if (root === ctx.cwd) {
		await addToProject(options, ctx);
		return;
	}
	const shown = new Plan(ctx.cwd).display(root);
	if (!(await confirmDirectory(shown, ctx))) {
		ctx.stdout.write(`${report.nothingChanged}\n`);
		return;
	}
	await addToProject(options, { ...ctx, cwd: root, projectPath: shown });
}
