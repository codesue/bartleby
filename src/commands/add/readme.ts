import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type TextSetting,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { textValue } from "../../inputs.js";
import { type License, projectLicense } from "../../license.js";
import { questions } from "../../messages.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import { render } from "../../templates.js";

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

/**
 * The name, tagline, summary, and author, asking for any that weren't passed or saved.
 * `root` is the project folder, whose name is offered as the project's name.
 */
export async function readmeValues(
	options: ReadmeOptions,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<ReadmeValues> {
	const saved = (key: TextSetting) => textSetting(config, key);
	const name = await textValue(
		"name",
		options.name,
		saved("name"),
		{ message: questions.name, initialValue: path.basename(root) },
		ctx,
	);
	const tagline = await textValue(
		"tagline",
		options.tagline,
		saved("tagline"),
		{ message: questions.tagline, placeholder: questions.taglineHint },
		ctx,
	);
	const summary = await textValue(
		"summary",
		options.summary,
		saved("summary"),
		{ message: questions.summary, placeholder: questions.summaryHint },
		ctx,
	);
	const author = await textValue(
		"author",
		options.author,
		saved("author"),
		{ message: questions.author },
		ctx,
	);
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
 * them in bartleby.toml so running it again asks nothing.
 */
export async function addReadme(options: AddReadmeOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const license = await projectLicense(config, ctx.cwd);
	const values = await readmeValues(options, config, ctx.cwd, ctx);
	const settings = updateConfig(config, { ...values });
	const plan = new Plan(ctx.cwd)
		.write("README.md", await renderReadme(values, license, ctx))
		.update(CONFIG_FILE, settings.contents, settings.changed);
	return runAddPlan(plan, options, ctx);
}
