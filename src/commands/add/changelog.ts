import {
	type ProjectConfig,
	readProjectConfig,
	textSetting,
} from "../../config.js";
import type { Context } from "../../context.js";
import { checkMissing, projectOffers } from "../../inputs.js";
import { Plan, type WriteOptions } from "../../plan.js";
import { changeSettings } from "../change-settings.js";
import { planChangelog } from "../project-files.js";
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
	await changeSettings(
		config,
		{ name, registries },
		async (from, quiet) =>
			planChangelog(
				new Plan(root),
				root,
				await nameValue(undefined, from, root, quiet),
				await registriesValue(undefined, from, root, quiet),
			),
		options,
		ctx,
	);
}
