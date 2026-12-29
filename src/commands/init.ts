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
import { type NamedLicense, projectDetails } from "../details.js";
import { exists, PAGE_DIRECTORY, PAGE_FILE, README_FILE } from "../files.js";
import { pageIgnoredBy, planSiteIgnore } from "../gitignore.js";
import {
	checkMissing,
	flagFor,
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
import { type Outcome, Plan, runAddPlan, type WriteOptions } from "../plan.js";
import { parseRegistries } from "../registries.js";
import { printSteps, type Step } from "../steps.js";
import { parseTopics, topicsValue } from "../topics.js";
import { PAGES_WORKFLOW } from "../workflows.js";
import { planChangelog } from "./add/changelog.js";
import {
	type DocsValues,
	docsDirectory,
	docsSteps,
	planDocs,
} from "./add/docs.js";
import {
	GITHUB_FILES,
	planGithub,
	registriesValue,
	warnOtherPublishers,
	wroteNewPublishWorkflow,
} from "./add/github.js";
import {
	authorValue,
	nameValue,
	type ReadmeValues,
	readmeValues,
	renderReadme,
	summaryValue,
} from "./add/readme.js";
import {
	type AddSiteOptions,
	checkSiteFlags,
	planSite,
	type SiteValues,
	siteNeeds,
	siteSettings,
	siteValues,
} from "./add/site.js";
import { lockStep } from "./lock.js";
import {
	deletedWorkflow,
	publishSteps,
	reportLeftOut,
	restoreStep,
	wroteNewWorkflow,
} from "./pages.js";
import { warnReadmeMismatch } from "./readme-mismatch.js";
import {
	descriptionStep,
	existingProjectSteps,
	repositoryDetails,
} from "./repository.js";

/** What init can add, by the names --add takes. They match the add commands. */
const CHOICES = ["readme", "changelog", "github", "site", "docs"] as const;
type Choice = (typeof CHOICES)[number];

/**
 * The files each choice writes. The docs have none here, because docs_directory
 * says where they go, and `check` doesn't compare them.
 */
const FILES: Record<Choice, string[]> = {
	readme: [README_FILE],
	changelog: [CHANGELOG_FILE, "RELEASING.md"],
	github: GITHUB_FILES.map((file) => `.github/${file}`),
	site: [PAGE_FILE, PAGES_WORKFLOW],
	docs: [],
};

/** The file that says which license the project has, for each choice with one. */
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

/** Why the project page starts without a tick: another tool may use site/. */
async function reasonNoSite(root: string): Promise<string | undefined> {
	const reasons = questions.notTicked;
	if ((await pageIgnoredBy(root)).length > 0) return reasons.siteIgnored;
	if (await exists(path.join(root, PAGE_DIRECTORY)))
		return reasons.directoryExists(PAGE_DIRECTORY);
	return undefined;
}

/**
 * Why the docs start without a tick: another tool may use their directory, or
 * they'd add a project page that starts without one.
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
 * project has all its files, or another tool may use its directory.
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
 * Bartleby couldn't ask and a file it wrote says there's no license.
 */
function warnNoLicenseFile(
	{ file, name }: NamedLicense,
	outcomes: Outcome[],
	dryRun: boolean,
	ctx: Context,
): void {
	const says: string[] = [];
	const add: string[] = [];
	for (const [choice, mentions] of Object.entries(MENTIONS_LICENSE)) {
		const outcome = outcomes.find(({ display }) => display === mentions);
		if (!outcome || outcome.status.startsWith("skip")) continue;
		says.push(mentions);
		add.push(choice);
	}
	if (says.length === 0) return;
	const id = licenseByName(name)?.id;
	let rerun: string | undefined;
	if (!dryRun)
		rerun = `bartleby init --add ${add.join(",")}${id ? ` --license ${id}` : ""} --force`;
	ctx.stderr.write(`${warnings.noLicenseFile(file, name, says, id, rerun)}\n`);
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

/**
 * Adds Bartleby to an existing project: any of the README, changelog, GitHub
 * files, project page, and docs, with bartleby.toml. Its questions offer what
 * the project's files say, and it asks them all before it writes anything.
 */
export async function initProject(options: InitOptions, ctx: Context) {
	const root = ctx.cwd;
	const config: ProjectConfig = await readProjectConfig(root);
	// Check the flags before asking anything.
	let newLicense: KnownLicense | undefined;
	if (options.license !== undefined) {
		newLicense = licenseFromFlag(options.license);
		await checkLicenseFlag(root, newLicense);
	}
	if (options.registries !== undefined) parseRegistries(options.registries);
	if (options.topics !== undefined) parseTopics(options.topics);
	await checkSiteFlags(options);

	const chosen = await chooseWhat(options.add, root, config, ctx);
	if (chosen.length === 0) {
		ctx.stdout.write(`${report.nothingChosen}\n`);
		return;
	}
	const addsPage = await docsNeedPage(root, chosen);
	if (addsPage) chosen.push("site");
	checkFlags(options, chosen);
	if (addsPage) ctx.stdout.write(`${report.docsAddPage}\n`);
	const has = (choice: Choice) => chosen.includes(choice);
	if (has("site")) {
		const ignoredBy = await pageIgnoredBy(root);
		if (ignoredBy.length > 0)
			ctx.stderr.write(`${warnings.pageIgnored(ignoredBy)}\n`);
	}

	const details = await projectDetails(root);
	const existingLicense = await projectLicense(config, root);
	const mentionsLicense = has("readme") || has("github");
	const hasLicense = Boolean(newLicense || existingLicense);
	// The license that package.json or pyproject.toml names, with no file for it.
	const named = mentionsLicense && !hasLicense ? details.license : undefined;
	if (named && ctx.prompter.interactive) {
		const known = licenseByName(named.name);
		if (known) newLicense = await offerLicense(named, known, ctx);
		else if (!(await continueUnlicensed(named, ctx))) {
			ctx.stdout.write(`${report.licenseFirst}\n`);
			return;
		}
	}
	const license = newLicense ?? existingLicense;
	let licenseToWrite: KnownLicense | undefined;
	if (!(await licenseInFile(root))) licenseToWrite = newLicense;
	const addsLicense = licenseToWrite !== undefined;
	await checkMissing(
		initNeeds(options, config, chosen, addsLicense),
		ctx,
		projectOffers(options, config, root, details),
	);

	const settings: Settings = {};
	let readme: ReadmeValues | undefined;
	let site: SiteValues | undefined;
	if (has("site")) {
		site = await siteValues(options, config, root, ctx, details);
		readme = site.readme;
		Object.assign(settings, siteSettings(site));
	} else if (has("readme")) {
		readme = await readmeValues(options, config, root, ctx, details);
		Object.assign(settings, readme);
	} else if (has("changelog") || has("docs")) {
		settings.name = await nameValue(options.name, config, root, ctx, details);
	}
	let docs: DocsValues | undefined;
	if (has("docs")) {
		const directory = docsDirectory(config);
		const name = settings.name ?? "";
		const summary =
			readme?.summary ?? (await summaryValue(options.summary, config, ctx));
		docs = { directory, name, summary };
		settings.summary = summary;
		settings.docs_directory = directory;
	}
	if (licenseToWrite && !readme)
		settings.author = await authorValue(options.author, config, ctx, details);
	if (has("github") && !site)
		settings.repository = await repositoryValue(
			options.repository,
			config,
			root,
			ctx,
		);
	const usesRegistries = has("changelog") || has("github");
	const registries = usesRegistries
		? await registriesValue(options.registries, config, root, ctx)
		: [];
	if (usesRegistries) settings.registries = registries;
	if (has("github"))
		settings.topics = await topicsValue(
			options.topics,
			config,
			ctx,
			details.keywords,
		);
	settings.license = newLicense?.id;
	const usesRepository = has("github") || has("site");
	const github = usesRepository
		? repositoryDetails(config, settings)
		: undefined;

	const plan = new Plan(root);
	if (has("readme") && readme)
		plan.write(README_FILE, await renderReadme(readme, license, ctx));
	if (has("changelog"))
		await planChangelog(plan, root, settings.name ?? "", registries);
	if (licenseToWrite)
		await planLicense(plan, root, licenseToWrite, settings.author ?? "", ctx);
	const leavesOut =
		site !== undefined && (await deletedWorkflow(config, site.siteUrl, root));
	if (site) await planSite(plan, root, site, leavesOut);
	if (docs) await planDocs(plan, root, docs);
	if (has("github")) await planGithub(plan, root, registries, license);
	if (has("site")) await planSiteIgnore(plan, root);
	const saved = updateConfig(config, settings);
	plan.update(CONFIG_FILE, saved.contents, saved.changed);
	if (has("github")) await warnOtherPublishers(root, registries, ctx);

	const outcomes = await runAddPlan(plan, options, ctx);
	if (leavesOut) reportLeftOut(options.dryRun ?? false, ctx);
	await warnReadmeMismatch(config, settings, outcomes, options, ctx);
	if (named && !ctx.prompter.interactive)
		warnNoLicenseFile(named, outcomes, options.dryRun ?? false, ctx);
	if (options.dryRun) return;
	const skipped = outcomes.some(({ status }) => status.startsWith("skip"));
	const { changed } = saved;
	const steps: (Step | undefined)[] = [];
	if (github)
		steps.push(...(await existingProjectSteps(github, changed, root)));
	else if (readme)
		steps.push(await descriptionStep(config, readme.tagline, changed, root));
	const isOnGithub = github !== undefined;
	if (site)
		steps.push(
			...(await publishSteps(config, site.siteUrl, isOnGithub, outcomes, root)),
		);
	else if (isOnGithub) steps.push(await lockStep(outcomes, root));
	if (site && leavesOut) steps.push(restoreStep(site.repository));
	const newPage = has("site") && wroteNewWorkflow(outcomes, root);
	if (has("github") && wroteNewPublishWorkflow(outcomes, root))
		steps.push(report.publishNext(registries));
	const isFirst = !steps.some(Boolean);
	const forDocs = docs ? docsSteps(root, docs, changed, outcomes, isFirst) : [];
	steps.push(...forDocs);
	// The steps for the docs end with how to preview both.
	if (newPage && forDocs.length === 0) steps.push(report.previewPage);
	if (await keepsOwnFiles(root, chosen, skipped)) steps.push(report.checkNext);
	printSteps(steps, ctx);
}
