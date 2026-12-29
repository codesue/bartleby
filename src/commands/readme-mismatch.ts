// The warning for a README that no longer matches bartleby.toml. Every command
// that can change the name, tagline, summary, or author shares it.
import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	type Settings,
	textSetting,
} from "../config.js";
import type { Context } from "../context.js";
import { README_FILE, readIfExists } from "../files.js";
import { warnings } from "../messages.js";
import type { Outcome, WriteOptions } from "../plan.js";

/** True if `text` has `value` as words of its own, so "io" isn't in "version". */
function hasWords(text: string, value: string): boolean {
	const escaped = value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
	const words = `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`;
	return new RegExp(words, "u").test(text);
}

/** True if the README, `text`, has the value `old` but not `next`, which replaced it. */
function hasOnlyOld(text: string, old: string, next: string): boolean {
	if (old === next || !hasWords(text, old)) return false;
	// "Lantern" doesn't count as new where it's part of the old "Lantern Reader".
	const rest = next.includes(old) ? text : text.replaceAll(old, " ");
	return !hasWords(rest, next);
}

/**
 * Warns when a command changed the name, tagline, summary, or author, and the
 * README has the value from before and not the new one. `config` is from before
 * the command ran, and `settings` are what it saved. Says nothing if the README
 * is written from the new values, or if the real run would ask whether to
 * replace it. `before` is the README's text from before the command edited it,
 * for a command that adds the new values to it.
 */
export async function warnReadmeMismatch(
	config: ProjectConfig,
	settings: Settings,
	outcomes: Outcome[],
	options: WriteOptions,
	ctx: Context,
	before?: string,
): Promise<void> {
	const file = path.join(ctx.cwd, README_FILE);
	const planned = outcomes.find((outcome) => outcome.file.path === file);
	const isKept = planned?.status.startsWith("skip");
	if (planned?.file.kind === "file" && !isKept) return;
	const readme = before ?? (await readIfExists(file, README_FILE));
	if (readme === undefined) return;

	// A paragraph can have line breaks in it.
	const oneLine = (text: string) => text.replace(/\s+/g, " ");
	const text = oneLine(readme);
	const found: string[] = [];
	for (const key of ["name", "tagline", "summary", "author"] as const) {
		const next = settings[key];
		if (next === undefined) continue;
		const old = textSetting(config, key);
		if (old === undefined) continue;
		if (hasOnlyOld(text, oneLine(old), oneLine(next))) found.push(key);
	}
	if (found.length === 0) return;
	const dryRun = options.dryRun ?? false;
	ctx.stderr.write(
		`${warnings.readmeMismatch(README_FILE, found, CONFIG_FILE, dryRun)}\n`,
	);
}
