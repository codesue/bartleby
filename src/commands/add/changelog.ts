import path from "node:path";
import {
	type ProjectConfig,
	readProjectConfig,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
import { render } from "../../templates.js";

/** The changelog's intro names the project if it has a saved name. */
export function changelogName(config: ProjectConfig): string {
	return textSetting(config, "project_name") ?? "this project";
}

/**
 * Plans CHANGELOG.md in Keep a Changelog format, starting with an Unreleased
 * section, and RELEASING.md, the checklist for a release.
 */
export async function planChangelog(
	plan: Plan,
	root: string,
	name: string,
): Promise<Plan> {
	return plan
		.write(
			path.join(root, "CHANGELOG.md"),
			await render("repo/CHANGELOG.md.njk", { name }),
		)
		.write(
			path.join(root, "RELEASING.md"),
			await render("repo/RELEASING.md.njk", { name }),
		);
}

/** Writes CHANGELOG.md and RELEASING.md. Asks nothing. */
export async function addChangelog(options: WriteOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const plan = await planChangelog(
		new Plan(ctx.cwd),
		ctx.cwd,
		changelogName(config),
	);
	return run(plan, options, ctx);
}
