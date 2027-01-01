// What init does for both a new project and one you already have: what you can
// add, the flags and questions for it, and the files it plans.
import path from "node:path";
import type { ProjectConfig, Settings } from "../config.js";
import type { Context } from "../context.js";
import type { NamedLicense, ProjectDetails } from "../details.js";
import { exists, PAGE_FILE } from "../files.js";
import {
	flagFor,
	missingFlags,
	type Needs,
	repositoryValue,
} from "../inputs.js";
import {
	type KnownLicense,
	type License,
	licenseFromFlag,
	planLicense,
} from "../license.js";
import { errors, listWords, report } from "../messages.js";
import type { Plan, WriteOptions } from "../plan.js";
import {
	parseRegistries,
	type Registry,
	savedRegistries,
} from "../registries.js";
import { parseTopics, savedTopics, topicsValue } from "../topics.js";
import type { DocsValues } from "./add/docs.js";
import { registriesValue } from "./add/github.js";
import {
	authorValue,
	nameValue,
	type ReadmeValues,
	readmeValues,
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
} from "./add/site.js";
import {
	docsDirectory,
	planChangelog,
	planDocs,
	planGithub,
	planNewSecurity,
	planReadme,
} from "./project-files.js";

/** What init can add, by the names --add takes. They match the add commands. */
export const CHOICES = [
	"readme",
	"changelog",
	"github",
	"site",
	"docs",
] as const;
export type Choice = (typeof CHOICES)[number];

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
export function parseChoices(value: string): Choice[] {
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

/**
 * What to add, with the project page if the docs need one. Fails on a flag that
 * nothing being added uses.
 */
export async function withPage(
	chosen: Choice[],
	options: InitOptions,
	root: string,
	ctx: Context,
): Promise<Choice[]> {
	const addsPage = await docsNeedPage(root, chosen);
	const all: Choice[] = addsPage ? [...chosen, "site"] : chosen;
	checkFlags(options, all);
	if (addsPage) {
		ctx.prompter.endSteps();
		ctx.stdout.write(`${report.docsAddPage}\n${gapBeforeQuestion(ctx)}`);
	}
	return all;
}

/** The values that what's being added needs. A new LICENSE needs the author. */
export function initNeeds(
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

/** Checks the flags' values before anything is asked. Returns the license from --license. */
export async function checkValues(
	options: InitOptions,
): Promise<KnownLicense | undefined> {
	let license: KnownLicense | undefined;
	if (options.license !== undefined) license = licenseFromFlag(options.license);
	if (options.registries !== undefined) parseRegistries(options.registries);
	if (options.topics !== undefined) parseTopics(options.topics);
	await checkSiteFlags(options);
	return license;
}

/** A blank line between a message and the question after it, or nothing when Bartleby can't ask. */
export function gapBeforeQuestion(ctx: Context): string {
	return ctx.prompter.interactive ? "\n" : "";
}

export interface Licenses {
	/** The one from --license or the question, which bartleby.toml saves. */
	added: KnownLicense | undefined;
	/** The one to write LICENSE for, when the project has no license file. */
	toWrite: KnownLicense | undefined;
	/** The one that package.json or pyproject.toml names, with no file for it. */
	named: NamedLicense | undefined;
}

/** What init is adding, and the project it's adding it to. */
export interface Adding {
	root: string;
	config: ProjectConfig;
	options: InitOptions;
	chosen: Choice[];
	details: ProjectDetails;
	licenses: Licenses;
}

/** The values for the new files, and the settings to save. */
export interface InitValues {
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
export async function initValues(
	adding: Adding,
	ctx: Context,
): Promise<InitValues> {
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
		};
		settings.docs_directory = docs.directory;
	}
	if (registries) settings.registries = registries;
	if (addsGithub) settings.topics = topics;
	settings.license = licenses.added?.id;
	return { settings, readme, site, docs, registries: registries ?? [] };
}

/** The flags for the questions that initValues will ask. */
export function questionFlags({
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

/** Plans the files for what was chosen, apart from .gitignore and bartleby.toml. */
export async function planChosen(
	plan: Plan,
	{ root, chosen, licenses }: Adding,
	{ settings, readme, site, docs, registries }: InitValues,
	license: License | undefined,
	leavesOutWorkflow: boolean,
	ctx: Context,
): Promise<void> {
	if (chosen.includes("readme") && readme)
		await planReadme(plan, root, readme, license, ctx);
	if (chosen.includes("changelog"))
		await planChangelog(plan, root, settings.name ?? "", registries);
	if (licenses.toWrite)
		await planLicense(plan, root, licenses.toWrite, settings.author ?? "", ctx);
	// Before the page, so the files in .github/ stay together in what it prints.
	if (docs) await planDocs(plan, root, docs);
	if (site) await planSite(plan, root, site, leavesOutWorkflow);
	if (chosen.includes("github")) {
		await planGithub(plan, root, registries, license);
		await planNewSecurity(plan, root, settings.repository ?? "");
	}
}
