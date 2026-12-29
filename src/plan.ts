// Every command writes files only through a Plan. It lists the files first,
// then either writes them or, with --dry-run, describes them.
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { Context } from "./context.js";
import { changedLines, measureChange } from "./diff.js";
import { checkCanWrite, writeWholeFile } from "./files.js";
import { fileState } from "./git.js";
import {
	type Change,
	describeFsError,
	errors,
	questions,
	report,
	type StartAgain,
	warnings,
} from "./messages.js";

export type Contents = string | Uint8Array;

/**
 * A file the plan writes. Only a plain file is replaced after asking; the
 * other kinds change an existing file without asking, and say how.
 */
export type PlannedFile = {
	/** Absolute path. */
	path: string;
	contents: Contents;
} & (
	| { kind: "file" }
	/** A settings file such as bartleby.toml, and the settings it saves. */
	| { kind: "settings"; saves: string[] }
	/** A file that only gains this line, such as _site/ in .gitignore. */
	| { kind: "line"; adds: string }
	/** A file that `release` or `retire` edits, such as package.json, and what the edit does, as in "sets version to 0.1.0". */
	| { kind: "edit"; edit: string }
);

type ConflictStatus = "replace" | "ask" | "skipExists" | "skipDeclined";

export type Outcome = {
	file: PlannedFile;
	/** The path as shown to the reader: relative to the working directory, with forward slashes. */
	display: string;
} & (
	| { status: "new" | "update" | "unchanged" }
	/**
	 * A plain file that exists and differs from what Bartleby would write.
	 * `ask` happens only in a dry run in a terminal: the real run would ask before replacing.
	 */
	| {
			status: ConflictStatus;
			change: Change;
	  }
);

export interface WriteOptions {
	dryRun?: boolean;
	force?: boolean;
}

export interface PlanOptions extends WriteOptions {
	/** Warn before replacing a file that git couldn't bring back. */
	warnBeforeReplacing?: boolean;
	/** How to start again after a write fails partway. By default, running the command again does the rest. */
	startAgain?: StartAgain;
}

/** True when `file` is `directory` or inside it, on any drive or system. */
export function isInside(directory: string, file: string): boolean {
	const relative = path.relative(directory, file);
	return (
		relative !== ".." &&
		!relative.startsWith(`..${path.sep}`) &&
		!path.isAbsolute(relative)
	);
}

/** A path as the reader sees it: relative to `cwd` when it's inside it, else absolute, with forward slashes. */
export function displayPath(cwd: string, absolute: string): string {
	const shown = isInside(cwd, absolute)
		? path.relative(cwd, absolute) || "."
		: absolute;
	return shown.split(path.sep).join("/");
}

export class Plan {
	readonly files: PlannedFile[] = [];

	constructor(readonly cwd: string) {}

	write(filePath: string, contents: Contents): this {
		return this.add({ path: filePath, contents, kind: "file" });
	}

	/**
	 * Plans a settings file. Unlike write(), an existing file is updated without
	 * asking, because it only records the answers the command was just given.
	 */
	update(filePath: string, contents: string, saves: string[]): this {
		return this.add({ path: filePath, contents, kind: "settings", saves });
	}

	/**
	 * Plans a file whose new contents are its old ones plus `line`. Like
	 * update(), an existing file is changed without asking.
	 */
	addLine(filePath: string, contents: string, line: string): this {
		return this.add({ path: filePath, contents, kind: "line", adds: line });
	}

	/**
	 * Plans a targeted edit to an existing file, such as a new version in
	 * package.json, or a file that's only Bartleby's to write, such as
	 * next-steps.md. Like update(), the file is changed without asking.
	 */
	edit(filePath: string, contents: string, description: string): this {
		return this.add({
			path: filePath,
			contents,
			kind: "edit",
			edit: description,
		});
	}

	private add(file: PlannedFile): this {
		const absolute = path.resolve(this.cwd, file.path);
		if (this.files.some((planned) => planned.path === absolute)) {
			throw new Error(`The plan already writes ${absolute}.`);
		}
		this.files.push({ ...file, path: absolute });
		return this;
	}

	/** Relative to the working directory when it's inside it, else absolute. */
	display(absolute: string): string {
		return displayPath(this.cwd, absolute);
	}
}

async function readExisting(
	plan: Plan,
	file: PlannedFile,
): Promise<Buffer | undefined> {
	try {
		return await readFile(file.path);
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "EISDIR")
			throw errors.pathIsDirectory(plan.display(file.path));
		// A file where a directory should be gives ENOTDIR on macOS and Linux, ENOENT on Windows.
		if (code === "ENOENT" || code === "ENOTDIR") {
			await checkDirectories(plan, file);
			return undefined;
		}
		throw errors.cannotReadFile(
			plan.display(file.path),
			describeFsError(error, "read"),
		);
	}
}

/** Fails if a file stands where one of the file's directories needs to be. */
async function checkDirectories(plan: Plan, file: PlannedFile): Promise<void> {
	let directory = path.dirname(file.path);
	while (directory !== path.dirname(directory)) {
		const info = await stat(directory).catch(() => undefined);
		if (info?.isDirectory()) return;
		if (info)
			throw errors.pathUnderFile(
				plan.display(file.path),
				plan.display(directory),
			);
		directory = path.dirname(directory);
	}
}

function toBuffer(contents: Contents): Buffer {
	return typeof contents === "string"
		? Buffer.from(contents, "utf8")
		: Buffer.from(contents);
}

/**
 * The files that the plan so far changes without asking, such as the version
 * files, as shown to the reader. Leaves out a file that's already as planned,
 * and a plain file, which someone might choose to keep.
 */
export async function editedFiles(plan: Plan): Promise<string[]> {
	const edited: string[] = [];
	for (const file of plan.files) {
		if (file.kind === "file") continue;
		const existing = await readExisting(plan, file);
		if (existing?.equals(toBuffer(file.contents))) continue;
		edited.push(plan.display(file.path));
	}
	return edited;
}

/** A plain file that differs from what Bartleby would write. */
interface Conflict {
	file: PlannedFile;
	display: string;
	existing: Buffer;
	change: Change;
}

/**
 * Warns about the files Bartleby may replace that git couldn't bring back.
 * `replacingNow` leaves out the advice to commit first, which comes too late with --force.
 */
async function warnAboutGit(
	conflicts: Conflict[],
	replacingNow: boolean,
	ctx: Context,
) {
	const noRepository: string[] = [];
	const changed: string[] = [];
	const untracked: string[] = [];
	for (const { file, display } of conflicts) {
		const state = await fileState(file.path);
		if (state === "noRepository") noRepository.push(display);
		if (state === "changed") changed.push(display);
		if (state === "untracked") untracked.push(display);
	}
	if (noRepository.length > 0)
		ctx.stderr.write(`${warnings.noRepository(noRepository, replacingNow)}\n`);
	if (changed.length > 0)
		ctx.stderr.write(`${warnings.uncommittedChanges(changed, replacingNow)}\n`);
	if (untracked.length > 0)
		ctx.stderr.write(`${warnings.neverCommitted(untracked, replacingNow)}\n`);
}

/** Asks whether to replace a file, showing what would change as often as asked. */
async function askToReplace(
	{ file, display, existing, change }: Conflict,
	ctx: Context,
): Promise<boolean> {
	const groups = changedLines(existing, toBuffer(file.contents));
	const { no, yes, show } = questions.replaceChoices;
	const options: { value: string; label: string }[] = [
		{ value: "no", label: no },
		{ value: "yes", label: yes },
	];
	if (groups) options.push({ value: "show", label: show });
	while (true) {
		const answer = await ctx.prompter.choose({
			message: questions.replace(display, change),
			options,
			initialValue: "no",
		});
		if (answer !== "show" || !groups) return answer === "yes";
		ctx.stdout.write(`${report.changedLines(display, groups)}\n`);
	}
}

/** Compares a planned file with what's on disk. A plain file that differs is a conflict. */
async function compareFile(
	plan: Plan,
	file: PlannedFile,
): Promise<Outcome | Conflict> {
	const display = plan.display(file.path);
	const existing = await readExisting(plan, file);
	if (existing === undefined) return { file, display, status: "new" };
	const next = toBuffer(file.contents);
	if (existing.equals(next)) return { file, display, status: "unchanged" };
	if (file.kind !== "file") return { file, display, status: "update" };
	const change = measureChange(existing, next);
	return { file, display, existing, change };
}

function isConflict(item: Outcome | Conflict): item is Conflict {
	return !("status" in item);
}

/** What happens to a file that differs, asking in a terminal unless --force or --dry-run was passed. */
async function settleConflict(
	conflict: Conflict,
	options: PlanOptions,
	ctx: Context,
): Promise<ConflictStatus> {
	if (options.force) return "replace";
	if (!ctx.prompter.interactive) return "skipExists";
	if (options.dryRun) return "ask";
	if (await askToReplace(conflict, ctx)) return "replace";
	return "skipDeclined";
}

/**
 * Works out what would happen to each file. In a terminal, asks before
 * replacing a file unless --force was passed; with --dry-run it only says
 * it would ask. Writes nothing.
 */
export async function decide(
	plan: Plan,
	options: PlanOptions,
	ctx: Context,
): Promise<Outcome[]> {
	const found: (Outcome | Conflict)[] = [];
	for (const file of plan.files) found.push(await compareFile(plan, file));

	const mayReplace = options.force || ctx.prompter.interactive;
	if (options.warnBeforeReplacing && mayReplace) {
		const replacingNow = Boolean(options.force && !options.dryRun);
		await warnAboutGit(found.filter(isConflict), replacingNow, ctx);
	}

	const outcomes: Outcome[] = [];
	for (const item of found) {
		if (!isConflict(item)) {
			outcomes.push(item);
			continue;
		}
		const { file, display, change } = item;
		const status = await settleConflict(item, options, ctx);
		outcomes.push({ file, display, status, change });
	}
	return outcomes;
}

type ReportLines = typeof report.dryRun | typeof report.done;

/** The line for a file that isn't there yet. */
function describeNew(
	file: PlannedFile,
	display: string,
	lines: ReportLines,
): string {
	if (file.kind === "line") return lines.newAdds(display, file.adds);
	if (file.kind === "settings") return lines.new(display, file.saves);
	return lines.new(display);
}

/** The line for a file that changes without asking. */
function describeUpdate(
	file: PlannedFile,
	display: string,
	lines: ReportLines,
): string {
	if (file.kind === "line") return lines.updateAdds(display, file.adds);
	if (file.kind === "edit") return lines.updateEdit(display, file.edit);
	if (file.kind === "settings") return lines.update(display, file.saves);
	// Only a plain file is replaced, never updated.
	throw new Error(`${display} is a plain file, so it can't be updated.`);
}

function describeOutcome(outcome: Outcome, dryRun: boolean): string {
	const { file, display } = outcome;
	const lines = dryRun ? report.dryRun : report.done;
	switch (outcome.status) {
		case "new":
			return describeNew(file, display, lines);
		case "update":
			return describeUpdate(file, display, lines);
		case "replace":
			return lines.replace(display, outcome.change);
		case "ask":
			return report.dryRun.ask(display, outcome.change);
		case "skipDeclined":
			// A dry run never asks, so it never has a declined file.
			return dryRun
				? report.dryRun.skipExists(display)
				: report.done.skipDeclined(display);
		default:
			return lines[outcome.status](display);
	}
}

export function describe(outcomes: Outcome[], dryRun: boolean): string[] {
	return outcomes.map((outcome) => describeOutcome(outcome, dryRun));
}

function isWritten({ status }: Outcome): boolean {
	return status === "new" || status === "replace" || status === "update";
}

/** Fails if any of the files can't be written, before one of them is. */
async function checkAllCanBeWritten(outcomes: Outcome[]): Promise<void> {
	for (const { file, display } of outcomes.filter(isWritten)) {
		try {
			await checkCanWrite(file.path);
		} catch (error) {
			throw errors.cannotWrite(display, describeFsError(error));
		}
	}
}

/**
 * Decides, then writes each file unless --dry-run and prints its line
 * before the next, so a failed write leaves a true record of what came before.
 * Before the first write, it checks that every file can be written.
 */
export async function runPlan(
	plan: Plan,
	options: PlanOptions,
	ctx: Context,
): Promise<Outcome[]> {
	const dryRun = options.dryRun ?? false;
	const outcomes = await decide(plan, options, ctx);
	const lines = describe(outcomes, dryRun);
	if (!dryRun) await checkAllCanBeWritten(outcomes);
	const written: string[] = [];
	for (const [index, outcome] of outcomes.entries()) {
		if (!dryRun && isWritten(outcome)) {
			const { file, display } = outcome;
			try {
				await writeWholeFile(file.path, file.contents);
			} catch (error) {
				const reason = describeFsError(error);
				throw errors.cannotWrite(display, reason, written, options.startAgain);
			}
			written.push(display);
		}
		ctx.stdout.write(`${lines[index]}\n`);
	}
	return outcomes;
}

/**
 * Carries out a plan for a project you already have, as runPlan does. It also
 * warns before replacing a file that git couldn't bring back.
 */
export async function runAddPlan(
	plan: Plan,
	options: WriteOptions,
	ctx: Context,
): Promise<Outcome[]> {
	return runPlan(plan, { ...options, warnBeforeReplacing: true }, ctx);
}

/** True when the plan wrote `file` where there was none. */
export function wroteNewFile(outcomes: Outcome[], file: string): boolean {
	return outcomes.some(
		(outcome) => outcome.file.path === file && outcome.status === "new",
	);
}
