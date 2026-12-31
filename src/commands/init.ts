import path from "node:path";
import { CHANGELOG_FILE } from "../changelog.js";
import {
	type ProjectConfig,
	readProjectConfig,
	type Settings,
} from "../config.js";
import type { Context } from "../context.js";
import {
	type NamedLicense,
	type ProjectDetails,
	projectDetails,
} from "../details.js";
import { exists, PAGE_DIRECTORY, PAGE_FILE, README_FILE } from "../files.js";
import { readGit } from "../git.js";
import { pageIgnoredBy, planSiteIgnore } from "../gitignore.js";
import {
	checkMissing,
	flagFor,
	missingFlags,
	type Needs,
	projectOffers,
	repositoryValue,
} from "../inputs.js";
import {
	type KnownLicense,
	licenseByName,
	licenseFromFlag,
	licenseInFile,
	planLicense,
	projectLicense,
} from "../license.js";
import { errors, listWords, questions, report, warnings } from "../messages.js";
import { type Outcome, Plan, type WriteOptions } from "../plan.js";
import {
	parseRegistries,
	type Registry,
	savedRegistries,
} from "../registries.js";
import { finishSetup, MOST_UNSAVED, type Step } from "../steps.js";
import { parseTopics, savedTopics, topicsValue } from "../topics.js";
import { PAGES_WORKFLOW } from "../workflows.js";
import { type DocsValues, docsSteps } from "./add/docs.js";
import {
	registriesValue,
	warnOtherPublishers,
	wroteNewPublishWorkflow,
} from "./add/github.js";
import {
	authorValue,
	nameValue,
	type ReadmeValues,
	readmeValues,
	summaryValue,
} from "./add/readme.js";
import {
	type AddSiteOptions,
	checkSiteFlags,
	type MainSiteValues,
	mainSiteValues,
	pageValues,
	planSite,
	type SiteValues,
	siteNeeds,
	siteSettings,
	warnSiteValues,
} from "./add/site.js";
import { changeSettings } from "./change-settings.js";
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
	planChangelog,
	planDocs,
	planGithub,
	planNewSecurity,
	planReadme,
	RELEASING_FILE,
} from "./project-files.js";
import {
	detailsStep,
	existingProjectSteps,
	type RepositoryDetails,
	reportingStep,
	repositoryDetails,
} from "./repository.js";

/** What init can add, by the names --add takes. They match the add commands. */
const CHOICES = ["readme", "changelog", "github", "site", "docs"] as const;
type Choice = (typeof CHOICES)[number];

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

export interface InitOptions extends AddSiteOptions, WriteOptions {
	add?: string;
	registries?: string;
	topics?: string;
	license?: string;
}

/** The choices that use each flag's value. */
const USED_BY = {
	name: ["readme", "changelog", "site", "docs"],
	tagline: ["readme", "site"],
	summary: ["readme", "site", "docs"],
	author: ["readme", "site"],
	authorWebsite: ["site"],
	repository: ["github", "site"],
	siteUrl: ["site"],
	initial: ["site"],
	accent: ["site"],
	registries: ["changelog", "github"],
	topics: ["github"],
} satisfies Partial<Record<keyof InitOptions, Choice[]>>;

/** The choices from --add, such as readme,changelog, in a fixed order. */
function parseChoices(value: string): Choice[] {
	const names = value
		.split(",")
		.map((name) => name.trim().toLowerCase())
		.filter(Boolean);
	const known = CHOICES.filter((choice) => names.includes(choice));
	if (known.length === 0 || names.some((name) => !isChoice(name)))
		throw errors.unknownChoice(value, listWords([...CHOICES]));
	return known;
}

function isChoice(name: string): name is Choice {
	return (CHOICES as readonly string[]).includes(name);
}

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
			ticked.push(value);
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

/** True when the docs are being added to a project that has no page to put them next to. */
async function docsNeedPage(root: string, chosen: Choice[]): Promise<boolean> {
	if (!chosen.includes("docs") || chosen.includes("site")) return false;
	return !(await exists(path.join(root, PAGE_FILE)));
}

/** Fails on a flag that nothing being added uses, rather than ignoring it. */
function checkFlags(options: InitOptions, chosen: Choice[]): void {
	for (const [key, choices] of Object.entries(USED_BY)) {
		if (options[key as keyof typeof USED_BY] === undefined) continue;
		if (choices.some((choice) => chosen.includes(choice))) continue;
		// A new LICENSE names the author.
		if (key === "author" && options.license !== undefined) continue;
		throw errors.unusedFlag(flagFor(key), listWords(choices, "or"));
	}
}

/** The values that what's being added needs. A new LICENSE needs the author. */
function initNeeds(
	options: InitOptions,
	config: ProjectConfig,
	chosen: Choice[],
	addsLicense: boolean,
): Needs {
	const all = siteNeeds(options, config);
	const needs: Needs = {};
	for (const [key, choices] of Object.entries(USED_BY)) {
		const flag = flagFor(key);
		// Bartleby can go on without the others, such as --topics.
		if (!(flag in all)) continue;
		const isUsed = choices.some((choice) => chosen.includes(choice));
		if (isUsed || (key === "author" && addsLicense)) needs[flag] = all[flag];
	}
	return needs;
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

/** Checks the flags' values before anything is asked. Returns the license from --license. */
async function checkValues(
	options: InitOptions,
	root: string,
): Promise<KnownLicense | undefined> {
	let license: KnownLicense | undefined;
	if (options.license !== undefined) {
		license = licenseFromFlag(options.license);
		await checkLicenseFlag(root, license);
	}
	if (options.registries !== undefined) parseRegistries(options.registries);
	if (options.topics !== undefined) parseTopics(options.topics);
	await checkSiteFlags(options);
	return license;
}

/** A blank line between a message and the question after it, or nothing when Bartleby can't ask. */
function gapBeforeQuestion(ctx: Context): string {
	return ctx.prompter.interactive ? "\n" : "";
}

/** What to add, with the project page if the docs need one. Empty if nothing was chosen. */
async function chooseWithPage(
	options: InitOptions,
	root: string,
	config: ProjectConfig,
	ctx: Context,
): Promise<Choice[]> {
	const chosen = await chooseWhat(options.add, root, config, ctx);
	if (chosen.length === 0) return [];
	const addsPage = await docsNeedPage(root, chosen);
	if (addsPage) chosen.push("site");
	checkFlags(options, chosen);
	if (addsPage)
		ctx.stdout.write(`${report.docsAddPage}\n${gapBeforeQuestion(ctx)}`);
	return chosen;
}

/** Warns if .gitignore leaves the project page out of git. */
async function warnPageIgnored(root: string, ctx: Context): Promise<void> {
	const ignoredBy = await pageIgnoredBy(root);
	if (ignoredBy.length > 0)
		ctx.stderr.write(
			`${warnings.pageIgnored(ignoredBy)}\n${gapBeforeQuestion(ctx)}`,
		);
}

interface Licenses {
	/** The one from --license or the question, which bartleby.toml saves. */
	added: KnownLicense | undefined;
	/** The one to write LICENSE for, when the project has no license file. */
	toWrite: KnownLicense | undefined;
	/** The one that package.json or pyproject.toml names, with no file for it. */
	named: NamedLicense | undefined;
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

/** What init is adding, and the project it's adding it to. */
interface Adding {
	root: string;
	config: ProjectConfig;
	options: InitOptions;
	chosen: Choice[];
	details: ProjectDetails;
	licenses: Licenses;
}

/** The values for the new files, and the settings to save. */
interface InitValues {
	settings: Settings;
	/** The README's values, which the project page uses too. */
	readme?: ReadmeValues;
	site?: SiteValues;
	docs?: DocsValues;
	registries: Registry[];
}

/**
 * Gathers every value that what's being added needs, asking for any that are
 * missing. The questions are in the order of their steps in question-steps.ts.
 */
async function initValues(adding: Adding, ctx: Context): Promise<InitValues> {
	const { root, config, options, chosen, details, licenses } = adding;
	const addsSite = chosen.includes("site");
	const addsDocs = chosen.includes("docs");
	const addsGithub = chosen.includes("github");
	const addsChangelog = chosen.includes("changelog");

	const settings: Settings = {};
	let main: MainSiteValues | undefined;
	let readme: ReadmeValues | undefined;
	if (addsSite) {
		main = await mainSiteValues(options, config, root, ctx, details);
		readme = main.readme;
	} else if (chosen.includes("readme")) {
		readme = await readmeValues(options, config, root, ctx, details);
	} else {
		if (addsChangelog || addsDocs)
			settings.name = await nameValue(options.name, config, root, ctx, details);
		if (addsDocs)
			settings.summary = await summaryValue(options.summary, config, ctx);
		if (licenses.toWrite)
			settings.author = await authorValue(options.author, config, ctx, details);
	}
	if (addsGithub && !main)
		settings.repository = await repositoryValue(
			options.repository,
			config,
			root,
			ctx,
		);
	const topics = addsGithub
		? await topicsValue(options.topics, config, ctx, details.keywords)
		: undefined;
	const registries =
		addsGithub || addsChangelog
			? await registriesValue(options.registries, config, root, ctx)
			: undefined;
	const site = main && (await pageValues(main, options, config, ctx));

	if (site) Object.assign(settings, siteSettings(site));
	else if (readme) Object.assign(settings, readme);
	let docs: DocsValues | undefined;
	if (addsDocs) {
		docs = {
			directory: docsDirectory(config),
			name: settings.name ?? "",
			summary: settings.summary ?? "",
		};
		settings.docs_directory = docs.directory;
	}
	if (registries) settings.registries = registries;
	if (addsGithub) settings.topics = topics;
	settings.license = licenses.added?.id;
	return { settings, readme, site, docs, registries: registries ?? [] };
}

/** The flags for the questions that initValues will ask. */
function questionFlags({
	options,
	config,
	chosen,
	licenses,
}: Adding): string[] {
	const needs = initNeeds(
		options,
		config,
		chosen,
		licenses.toWrite !== undefined,
	);
	const isUsed = (choices: Choice[]) =>
		choices.some((choice) => chosen.includes(choice));
	if (isUsed(USED_BY.topics))
		needs["--topics"] = options.topics ?? savedTopics(config);
	if (isUsed(USED_BY.registries))
		needs["--registries"] = options.registries ?? savedRegistries(config);
	return missingFlags(needs);
}

/**
 * Plans everything init writes except bartleby.toml. `leavesOutWorkflow` is
 * true if someone deleted the Pages workflow.
 */
async function planInit(
	adding: Adding,
	leavesOutWorkflow: boolean,
	ctx: Context,
): Promise<Plan> {
	const { root, config, chosen, licenses } = adding;
	const values = await initValues(adding, ctx);
	const { settings, readme, site, docs, registries } = values;
	const license = await projectLicense(config, root);
	const plan = new Plan(root);
	if (chosen.includes("readme") && readme)
		await planReadme(plan, root, readme, license, ctx);
	if (chosen.includes("changelog"))
		await planChangelog(plan, root, settings.name ?? "", registries);
	if (licenses.toWrite)
		await planLicense(plan, root, licenses.toWrite, settings.author ?? "", ctx);
	if (site) await planSite(plan, root, site, leavesOutWorkflow);
	if (docs) await planDocs(plan, root, docs);
	if (chosen.includes("github")) {
		await planGithub(plan, root, registries, license);
		await planNewSecurity(plan, root, settings.repository ?? "");
	}
	if (site) await planSiteIgnore(plan, root);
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

/**
 * The steps before the others: commit, or start a git repository, then set up
 * the project on GitHub. `count` is how many others there are. If there are too
 * few steps to save, this adds none for git.
 */
async function firstSteps(
	{ root, config }: Adding,
	readme: ReadmeValues | undefined,
	github: RepositoryDetails | undefined,
	changed: string[],
	count: number,
): Promise<Step[]> {
	const afterCommit = count >= MOST_UNSAVED;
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
	if (steps.length + count <= MOST_UNSAVED) return steps;
	if (await readGit(root)) return [report.commitChanges, ...steps];
	// With no git repository, the steps for GitHub already start with one.
	return github ? steps : [report.startRepository];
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
	{ changed, leavesOut, outcomes }: InitResult,
): Promise<Step[]> {
	const { root, config, chosen } = adding;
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
	const first = await firstSteps(
		adding,
		readme,
		github,
		changed,
		others.length,
	);
	return [...first, ...others];
}

/**
 * Adds Bartleby to an existing project: any of the README, changelog, GitHub
 * files, project page, and docs, with bartleby.toml. Its questions offer what it
 * finds in the project's files, and it asks them all before it writes anything.
 */
export async function initProject(options: InitOptions, ctx: Context) {
	const root = ctx.cwd;
	const config: ProjectConfig = await readProjectConfig(root);
	const fromFlag = await checkValues(options, root);
	const chosen = await chooseWithPage(options, root, config, ctx);
	if (chosen.length === 0) {
		ctx.stdout.write(`${report.nothingChosen}\n`);
		return;
	}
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
