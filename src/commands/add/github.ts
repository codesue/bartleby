import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { type License, projectLicense } from "../../license.js";
import { questions } from "../../messages.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import {
	detectRegistries,
	ecosystems,
	parseRegistries,
	REGISTRIES,
	REGISTRY_LABELS,
	type Registry,
	savedRegistries,
	sortRegistries,
} from "../../registries.js";
import { render } from "../../templates.js";

export interface AddGithubOptions extends WriteOptions {
	registries?: string;
}

/**
 * The registries from --registries, then from bartleby.toml, then from a
 * question that starts with the detected ones ticked. Outside a terminal,
 * the detected ones.
 */
export async function registriesValue(
	flag: string | undefined,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<Registry[]> {
	if (flag !== undefined) return parseRegistries(flag);

	const saved = savedRegistries(config);
	if (saved !== undefined) return saved;

	const detected = await detectRegistries(root);
	if (!ctx.prompter.interactive) return detected;
	const answer = await ctx.prompter.multiselect<Registry>({
		message: questions.registries,
		flag: "--registries",
		setting: "registries",
		options: REGISTRIES.map((value) => ({
			value,
			...REGISTRY_LABELS[value],
		})),
		initialValues: detected,
	});
	return sortRegistries(answer);
}

/** The files `add github` writes, in .github/. */
export const GITHUB_FILES = [
	"ISSUE_TEMPLATE/bug.md",
	"ISSUE_TEMPLATE/idea.md",
	"PULL_REQUEST_TEMPLATE.md",
	"dependabot.yml",
];

/** Plans the issue templates, the pull request template, and dependabot.yml in `root`/.github. */
export async function planGithub(
	plan: Plan,
	root: string,
	registries: Registry[],
	license: License | undefined,
): Promise<Plan> {
	const github = path.join(root, ".github");
	const values = {
		license: license ?? null,
		ecosystems: ecosystems(registries),
	};
	for (const file of GITHUB_FILES)
		plan.write(
			path.join(github, file),
			await render(`repo/.github/${file}.njk`, values),
		);
	return plan;
}

/** Writes .github/ and saves the registries in bartleby.toml. */
export async function addGithub(options: AddGithubOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const license = await projectLicense(config, ctx.cwd);
	const registries = await registriesValue(
		options.registries,
		config,
		ctx.cwd,
		ctx,
	);
	const settings = updateConfig(config, { registries });
	const plan = await planGithub(
		new Plan(ctx.cwd),
		ctx.cwd,
		registries,
		license,
	);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	return runAddPlan(plan, options, ctx);
}
