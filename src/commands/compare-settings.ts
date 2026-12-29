// Plans a command's files twice: with the settings it saves, and with the ones
// from before. The plan can then tell a file someone edited from one that only
// has old values.
import { isDeepStrictEqual } from "node:util";
import type { ProjectConfig, Settings } from "../config.js";
import type { Context } from "../context.js";
import { BartlebyError } from "../errors.js";
import type { Plan } from "../plan.js";
import { NonInteractivePrompter } from "../prompter.js";

/** Plans a command's files, with every value from `config`. */
export type PlanFiles = (config: ProjectConfig, ctx: Context) => Promise<Plan>;

/** True if a setting has a value. An empty one counts as missing. */
function hasValue(value: unknown): boolean {
	if (typeof value === "string") return value.trim() !== "";
	return value !== undefined;
}

/** The settings before and after a command saves `settings` in `config`, and the names of the saved ones that change. */
export function compareSettings(
	config: ProjectConfig,
	settings: Settings,
): { before: ProjectConfig; after: ProjectConfig; changes: string[] } {
	const given = Object.entries(settings).filter(([, value]) => hasValue(value));
	const saved = Object.entries(config.raw).filter(([, value]) =>
		hasValue(value),
	);
	const after = Object.fromEntries([...saved, ...given]);
	// A setting with no value yet counts as the new one, because no file has an
	// older value.
	const before = Object.fromEntries([...given, ...saved]);
	const changes = given
		.map(([key]) => key)
		.filter((key) => !isDeepStrictEqual(before[key], after[key]));
	return { before: { raw: before }, after: { raw: after }, changes };
}

/**
 * The plan from `planFiles` for a command that saves `settings` in `config`. If
 * the command changes a saved setting, the plan also knows what the files were
 * like before.
 */
export async function planChange(
	config: ProjectConfig,
	settings: Settings,
	planFiles: PlanFiles,
	ctx: Context,
): Promise<Plan> {
	const { before, after, changes } = compareSettings(config, settings);
	// The command has asked for every value, and warned about them.
	const quiet: Context = {
		...ctx,
		prompter: new NonInteractivePrompter(),
		stderr: { write() {} },
	};
	const plan = await planFiles(after, quiet);
	if (changes.length === 0) return plan;
	try {
		return plan.compareWith(await planFiles(before, quiet), changes);
	} catch (error) {
		// A saved value that Bartleby can't use, such as a misspelled accent, never
		// made a file, so there's nothing to compare.
		if (error instanceof BartlebyError) return plan;
		throw error;
	}
}
