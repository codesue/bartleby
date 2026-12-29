import path from "node:path";
import { CHANGELOG_FILE } from "../../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { checkMissing, projectOffers } from "../../inputs.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import type { Registry } from "../../registries.js";
import { render } from "../../templates.js";
import { warnReadmeMismatch } from "../readme-mismatch.js";
import { registriesValue } from "./github.js";
import { nameValue } from "./readme.js";

export interface AddChangelogOptions extends WriteOptions {
	name?: string;
	registries?: string;
}

/** What update and check call the project: its saved name, if it has one. */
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
			path.join(root, CHANGELOG_FILE),
			await render("repo/CHANGELOG.md.njk", { name }),
		)
		.write(
			path.join(root, "RELEASING.md"),
			await render("repo/RELEASING.md.njk", { name, registries }),
		);
}

/**
 * Writes CHANGELOG.md and RELEASING.md for the project's name and
 * registries, and saves both in bartleby.toml.
 */
export async function addChangelog(options: AddChangelogOptions, ctx: Context) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	await checkMissing(
		{ "--name": options.name ?? textSetting(config, "name") },
		ctx,
		projectOffers(options, config, root),
	);
	const name = await nameValue(options.name, config, root, ctx);
	const registries = await registriesValue(
		options.registries,
		config,
		root,
		ctx,
	);
	const values = { name, registries };
	const settings = updateConfig(config, values);
	const plan = await planChangelog(new Plan(root), root, name, registries);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	const outcomes = await runAddPlan(plan, options, ctx);
	await warnReadmeMismatch(config, values, outcomes, options, ctx);
}
