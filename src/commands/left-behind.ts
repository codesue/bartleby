// The warning for files that still have an old value after a command changes a
// setting. It covers every file Bartleby writes from the settings, except the
// ones this command writes too.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type ProjectConfig, type Settings, textSetting } from "../config.js";
import type { Context } from "../context.js";
import { BartlebyError } from "../errors.js";
import { exists } from "../files.js";
import { loadCharter, toInitial } from "../icon.js";
import { LICENSES, planLicense, projectLicense } from "../license.js";
import { type LeftBehindFix, warnings } from "../messages.js";
import {
	compareWithBefore,
	isInside,
	kept,
	type PlainFile,
	Plan,
	type WriteOptions,
} from "../plan.js";
import { savedRegistries } from "../registries.js";
import { SOCIAL_PREVIEW } from "../social-preview.js";
import { accentTones, resolveAccent } from "../tokens.js";
import { compareSettings, planChange } from "./compare-settings.js";
import {
	docsDirectory,
	ICON_FILES,
	planChangelog,
	planDocs,
	planGithub,
	planIcon,
	planPage,
	planReadme,
	planSecurity,
	planSocialPreview,
	RELEASING_FILE,
	SECURITY_FILE,
	securityFile,
} from "./project-files.js";

/** The files that a change leaves with an old value. */
export interface LeftBehind {
	/** The settings that change. */
	changes: string[];
	/** The files, as shown to the reader, by what to do about them. */
	files: Map<LeftBehindFix, string[]>;
}

/** Plans every file Bartleby can write from the settings in `config`. A value that isn't saved is left empty. */
async function planEverything(
	config: ProjectConfig,
	ctx: Context,
): Promise<Plan> {
	const root = ctx.cwd;
	const text = (key: Parameters<typeof textSetting>[1]) =>
		textSetting(config, key) ?? "";
	const readme = {
		name: text("name"),
		tagline: text("tagline"),
		summary: text("summary"),
		author: text("author"),
	};
	const registries = savedRegistries(config) ?? [];
	const license = await projectLicense(config, root);

	const plan = new Plan(root);
	await planReadme(plan, root, readme, license, ctx);
	await planChangelog(plan, root, readme.name, registries);
	const known = LICENSES.find(({ title }) => title === license?.title);
	if (license && known) {
		const file = { ...known, file: license.file };
		await planLicense(plan, root, file, readme.author, ctx);
	}
	await planPage(plan, root, { ...readme, repository: text("repository") });
	await planDocs(plan, root, { directory: docsDirectory(config), ...readme });
	await planGithub(plan, root, registries, license);
	const security = await securityFile(root);
	await planSecurity(plan, root, text("repository"), security);

	const accent = resolveAccent(text("accent"), await accentTones());
	if (!accent) return plan;
	const initial = toInitial(text("initial"));
	if (initial && text("icons_directory"))
		planIcon(plan, text("icons_directory"), {
			initial,
			accent,
			keptLowContrast: false,
			font: await loadCharter(),
		});
	if (text("social_preview_directory"))
		await planSocialPreview(plan, text("social_preview_directory"), {
			...readme,
			siteUrl: text("site_url"),
			accent,
		});
	return plan;
}

/** The text on one line, because a paragraph can have line breaks in it. */
function oneLine(text: string): string {
	return text.replace(/\s+/g, " ").trim();
}

/** True if `text` has `value` as words of its own, so "io" isn't in "version". */
function hasWords(text: string, value: string): boolean {
	const escaped = value.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");
	const words = `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`;
	return new RegExp(words, "u").test(text);
}

/** True if `text` has the value `old` but not `next`, which replaced it. */
function hasOnlyOld(text: string, old: string, next: string): boolean {
	if (!hasWords(text, old)) return false;
	// "Lantern" doesn't count as new where it's part of the old "Lantern Reader".
	const rest = next.includes(old) ? text : text.replaceAll(old, " ");
	return !hasWords(rest, next);
}

/**
 * True if an edited file still says what it did before the change. A value such
 * as the name is in the file word for word, so it looks for the old one. Others,
 * such as registries, change whole lines, so it looks for those.
 */
function saysOldValue(
	file: PlainFile,
	existing: Buffer,
	values: [old: unknown, next: unknown][],
): boolean {
	const text = oneLine(existing.toString("utf8"));
	const before = kept(file, file.before ?? "", existing).toString("utf8");
	const after = kept(file, file.contents, existing).toString("utf8");

	const inText: string[] = [];
	for (const [old, next] of values) {
		if (typeof old !== "string" || typeof next !== "string") continue;
		if (!hasWords(oneLine(before), oneLine(old))) continue;
		if (hasOnlyOld(text, oneLine(old), oneLine(next))) return true;
		inText.push(oneLine(old), oneLine(next));
	}

	const otherLines = (contents: string) =>
		contents
			.split("\n")
			.map(oneLine)
			.filter((line) => line && !inText.some((value) => line.includes(value)));
	const oldLines = otherLines(before);
	const newLines = otherLines(after);
	return (
		newLines.some((line) => !oldLines.includes(line) && !text.includes(line)) ||
		oldLines.some((line) => !newLines.includes(line) && text.includes(line))
	);
}

/** True if a file, with `existing` in it, would still have an old value. */
function hasOldValue(
	file: PlainFile,
	existing: Buffer,
	values: [old: unknown, next: unknown][],
): boolean {
	const { usesChange, isEdited } = compareWithBefore(file, existing);
	if (!usesChange) return false;
	if (!isEdited) return true;
	// There's no telling what a picture that Bartleby didn't draw shows.
	if (typeof file.contents !== "string") return false;
	return saysOldValue(file, existing, values);
}

/** What to do about a file with an old value. The ones people write are theirs to change. */
function fixFor(root: string, file: string): LeftBehindFix {
	const name = path.basename(file);
	if (name === SOCIAL_PREVIEW.file) return "socialPreview";
	if (Object.values<string>(ICON_FILES).includes(name)) return "icon";
	if (name === RELEASING_FILE) return "update";
	// People write part of the security policy, so update leaves it alone.
	if (name === path.basename(SECURITY_FILE)) return "byHand";
	if (isInside(path.join(root, ".github"), file)) return "update";
	return "byHand";
}

/**
 * Finds the files that would still have an old value after a command saves
 * `settings` in `config`, leaving out the ones in `plan` that the command
 * writes. Undefined if there are none. Call it before the command writes
 * anything, because retire's notice puts the new name in a file that has the
 * old one everywhere else.
 */
export async function findLeftBehind(
	config: ProjectConfig,
	settings: Settings,
	plan: Plan,
	ctx: Context,
): Promise<LeftBehind | undefined> {
	const { changes } = compareSettings(config, settings);
	if (changes.length === 0) return undefined;

	const root = ctx.cwd;
	// When --out moves the icons, the ones in the old directory are only copies.
	const directories = Object.fromEntries(
		Object.entries(settings).filter(([key]) => key.endsWith("_directory")),
	);
	const everything = await planChange(
		config,
		settings,
		(from, quiet) =>
			planEverything({ raw: { ...from.raw, ...directories } }, quiet),
		ctx,
	).catch((error) => {
		// A setting that this command doesn't use has a value Bartleby can't use.
		if (error instanceof BartlebyError) return undefined;
		throw error;
	});
	if (!everything) return undefined;

	const values = changes.map((key): [unknown, unknown] => [
		config.raw[key],
		settings[key as keyof Settings],
	]);
	const written = new Set(
		plan.files.filter(({ kind }) => kind === "file").map((file) => file.path),
	);
	const files: LeftBehind["files"] = new Map();
	const add = (fix: LeftBehindFix, file: string) =>
		files.set(fix, [...(files.get(fix) ?? []), plan.display(file)]);

	for (const file of everything.files) {
		if (file.kind !== "file" || written.has(file.path)) continue;
		const existing = await readFile(file.path).catch(() => undefined);
		if (existing === undefined) continue;
		if (hasOldValue(file, existing, values))
			add(fixFor(root, file.path), file.path);
	}
	for (const file of everything.notNeeded)
		if (await exists(file)) add("delete", file);
	return files.size > 0 ? { changes, files } : undefined;
}

/** Warns about the files that findLeftBehind found. */
export function warnLeftBehind(
	found: LeftBehind | undefined,
	options: WriteOptions,
	ctx: Context,
): void {
	if (!found) return;
	const { changes, files } = found;
	const dryRun = options.dryRun ?? false;
	const inTerminal = ctx.prompter.interactive;
	ctx.stderr.write(
		`${warnings.leftBehind(changes, files, dryRun, inTerminal)}\n`,
	);
}
