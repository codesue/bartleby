// How init and the add commands save settings. bartleby.toml and the files that
// use a setting change together, or not at all.
import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	type Settings,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { type Outcome, runAddPlan, type WriteOptions } from "../plan.js";
import { type PlanFiles, planChange } from "./compare-settings.js";
import { findLeftBehind, warnLeftBehind } from "./left-behind.js";

/**
 * Writes the files from `planFiles` and saves `settings` in bartleby.toml.
 * Then warns about any other file that still has an old value. Returns what
 * happened to each file, and the names of the settings that are new or changed.
 */
export async function changeSettings(
	config: ProjectConfig,
	settings: Settings,
	planFiles: PlanFiles,
	options: WriteOptions,
	ctx: Context,
): Promise<{ outcomes: Outcome[]; changed: string[] }> {
	const plan = await planChange(config, settings, planFiles, ctx);
	const leftBehind = await findLeftBehind(config, settings, plan, ctx);
	const { contents, changed } = updateConfig(config, settings);
	// Last, so if a write fails, running the command again finds the old settings
	// and does the rest.
	plan.update(path.join(ctx.cwd, CONFIG_FILE), contents, changed);
	const outcomes = await runAddPlan(plan, options, ctx);
	warnLeftBehind(leftBehind, options, ctx);
	return { outcomes, changed };
}
