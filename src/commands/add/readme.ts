import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import {
	likelyName,
	offeredDetails,
	type ProjectDetails,
} from "../../details.js";
import { README_FILE } from "../../files.js";
import {
	checkMissing,
	lineFlag,
	type Needs,
	projectOffers,
	textValue,
} from "../../inputs.js";
import { type License, projectLicense } from "../../license.js";
import { questions } from "../../messages.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import { printSteps } from "../../steps.js";
import { render } from "../../templates.js";
import { warnReadmeMismatch } from "../readme-mismatch.js";
import { detailsStep } from "../repository.js";

export interface ReadmeOptions {
	name?: string;
	tagline?: string;
	summary?: string;
	author?: string;
}

export interface AddReadmeOptions extends ReadmeOptions, WriteOptions {}

export interface ReadmeValues {
	name: string;
	tagline: string;
	summary: string;
	/** The name in the copyright notice or license. */
	author: string;
}

/** Fails on an empty or multi-line README flag, so nothing is asked first. */
export function checkReadmeFlags(options: ReadmeOptions): void {
	for (const key of ["name", "tagline", "summary", "author"] as const) {
		const value = options[key];
		if (value !== undefined) lineFlag(`--${key}`, value);
	}
}

/** The values a README needs. */
export function readmeNeeds(
	options: ReadmeOptions,
	config: ProjectConfig,
): Needs {
	return {
		"--name": options.name ?? textSetting(config, "name"),
		"--tagline": options.tagline ?? textSetting(config, "tagline"),
		"--summary": options.summary ?? textSetting(config, "summary"),
		"--author": options.author ?? textSetting(config, "author"),
	};
}

/**
 * The project's name, asking if it wasn't passed or saved. The question offers
 * the name in `details`, or else the name of `root`, the project directory.
 */
export async function nameValue(
	flag: string | undefined,
	config: ProjectConfig,
	root: string,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<string> {
	return textValue(
		"name",
		flag,
		textSetting(config, "name"),
		{
			message: questions.name,
			initialValue: likelyName(root, details)?.value,
		},
		ctx,
	);
}

/** The project's tagline, asking if it wasn't passed or saved. The question offers the description in `details`. */
export async function taglineValue(
	flag: string | undefined,
	config: ProjectConfig,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<string> {
	return textValue(
		"tagline",
		flag,
		textSetting(config, "tagline"),
		{
			message: questions.tagline,
			placeholder: questions.taglineHint,
			initialValue: details.description?.value,
		},
		ctx,
	);
}

/** The project's summary, asking if it wasn't passed or saved. */
export async function summaryValue(
	flag: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<string> {
	return textValue(
		"summary",
		flag,
		textSetting(config, "summary"),
		{ message: questions.summary, placeholder: questions.summaryHint },
		ctx,
	);
}

/** The name in the copyright notice or license, asking if it wasn't passed or saved. */
export async function authorValue(
	flag: string | undefined,
	config: ProjectConfig,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<string> {
	return textValue(
		"author",
		flag,
		textSetting(config, "author"),
		{ message: questions.author, initialValue: details.author?.value },
		ctx,
	);
}

/**
 * The name, tagline, summary, and author, asking for any that weren't passed
 * or saved. The questions offer what `details` has.
 */
export async function readmeValues(
	options: ReadmeOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
	details: ProjectDetails = {},
): Promise<ReadmeValues> {
	const name = await nameValue(options.name, config, root, ctx, details);
	const tagline = await taglineValue(options.tagline, config, ctx, details);
	const summary = await summaryValue(options.summary, config, ctx);
	const author = await authorValue(options.author, config, ctx, details);
	return { name, tagline, summary, author };
}

/** README.md, ending with a License section if the project has one, else Copyright. */
export function renderReadme(
	values: ReadmeValues,
	license: License | undefined,
	ctx: Context,
): Promise<string> {
	return render("readme/README.md.njk", {
		...values,
		license: license ?? null,
		year: ctx.now.getFullYear(),
	});
}

/**
 * Writes README.md from the name, tagline, summary, and author, and saves
 * them in bartleby.toml so running it again asks nothing. Prints how to set
 * the GitHub repository's description when the tagline changes.
 */
export async function addReadme(options: AddReadmeOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	// Check the flags before asking anything.
	checkReadmeFlags(options);
	const details = await offeredDetails(ctx.cwd);
	await checkMissing(
		readmeNeeds(options, config),
		ctx,
		projectOffers(options, config, ctx.cwd, details),
	);
	const license = await projectLicense(config, ctx.cwd);
	const values = await readmeValues(options, config, ctx.cwd, ctx, details);
	const settings = updateConfig(config, { ...values });
	const plan = new Plan(ctx.cwd)
		.write(README_FILE, await renderReadme(values, license, ctx))
		.update(CONFIG_FILE, settings.contents, settings.changed);
	const outcomes = await runAddPlan(plan, options, ctx);
	await warnReadmeMismatch(config, { ...values }, outcomes, options, ctx);
	if (options.dryRun) return;
	const { tagline } = values;
	const step = await detailsStep(
		config,
		{ tagline },
		settings.changed,
		"Next",
		ctx.cwd,
	);
	printSteps([step], ctx);
}
