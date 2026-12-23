import path from "node:path";
import {
	type ProjectConfig,
	readProjectConfig,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import {
	detectRegistries,
	type Registry,
	savedRegistries,
} from "../../registries.js";
import { render } from "../../templates.js";

/** The changelog's intro names the project if it has a saved name. */
export function changelogName(config: ProjectConfig): string {
	return textSetting(config, "name") ?? "this project";
}

/**
 * Plans CHANGELOG.md in Keep a Changelog format, starting with an Unreleased
 * section, and RELEASING.md, the checklist for a release. RELEASING.md says
 * how to try a candidate from each of `registries`.
 */
export async function planChangelog(
	plan: Plan,
	root: string,
	name: string,
	registries: Registry[],
): Promise<Plan> {
	return plan
		.write(
			path.join(root, "CHANGELOG.md"),
			await render("repo/CHANGELOG.md.njk", { name }),
		)
		.write(
			path.join(root, "RELEASING.md"),
			await render("repo/RELEASING.md.njk", { name, registries }),
		);
}

/**
 * Writes CHANGELOG.md and RELEASING.md, for the registries saved in
 * bartleby.toml or else the ones the project's files show. Asks nothing.
 */
export async function addChangelog(options: WriteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const registries =
		savedRegistries(config) ?? (await detectRegistries(ctx.cwd));
	const plan = await planChangelog(
		new Plan(ctx.cwd),
		ctx.cwd,
		changelogName(config),
		registries,
	);
	return runAddPlan(plan, options, ctx);
}
