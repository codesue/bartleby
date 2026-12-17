// Every command writes files only through a Plan. It lists the files first,
// then either writes them or, with --prefer-not, describes them.
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Context } from "./context.js";
import {
	type Change,
	describeFsError,
	errors,
	questions,
	report,
} from "./messages.js";

export type Contents = string | Uint8Array;

export interface PlannedFile {
	/** Absolute path. */
	path: string;
	contents: Contents;
	/**
	 * Set for a settings file such as .bartleby.toml: the settings it saves.
	 * Bartleby updates these files without asking, and says what it saved.
	 */
	saves?: string[];
	/**
	 * Set for a file that only gains this line, such as dead-letter-office/
	 * in .gitignore. Bartleby adds it without asking, and says what it added.
	 */
	adds?: string;
	/**
	 * Set for a file that `release` edits, such as package.json: what the edit
	 * does, as in "sets version to 0.1.0". Changed without asking, like a settings file.
	 */
	edit?: string;
}

export type Status =
	"new" | "replace" | "update" | "unchanged" | "skipExists" | "skipDeclined";

export interface Outcome {
	file: PlannedFile;
	/** The path as shown to the reader: relative to the working folder, with forward slashes. */
	display: string;
	status: Status;
	/** Set when the file exists and differs from what Bartleby would write. */
	change?: Change;
}

export interface WriteOptions {
	preferNot?: boolean;
	force?: boolean;
}

export class Plan {
	readonly files: PlannedFile[] = [];

	constructor(readonly cwd: string) {}

	write(filePath: string, contents: Contents): this {
		return this.add({ path: filePath, contents });
	}

	/**
	 * Plans a settings file. Unlike write(), an existing file is updated without
	 * asking, because it only records the answers the command was just given.
	 */
	update(filePath: string, contents: string, saves: string[]): this {
		return this.add({ path: filePath, contents, saves });
	}

	/**
	 * Plans a file whose new contents are its old ones plus `line`. Like
	 * update(), an existing file is changed without asking.
	 */
	addLine(filePath: string, contents: string, line: string): this {
		return this.add({ path: filePath, contents, adds: line });
	}

	/**
	 * Plans a targeted edit to an existing file, such as a new version in
	 * package.json. Like update(), the file is changed without asking.
	 */
	edit(filePath: string, contents: string, description: string): this {
		return this.add({ path: filePath, contents, edit: description });
	}

	private add(file: PlannedFile): this {
		const absolute = path.resolve(this.cwd, file.path);
		if (this.files.some((planned) => planned.path === absolute)) {
			throw new Error(`The plan already writes ${absolute}.`);
		}
		this.files.push({ ...file, path: absolute });
		return this;
	}

	/** Relative to the working folder when it's inside it, else absolute. */
	display(absolute: string): string {
		const relative = path.relative(this.cwd, absolute);
		const inside =
			relative !== ".." &&
			!relative.startsWith(`..${path.sep}`) &&
			!path.isAbsolute(relative);
		const shown = inside ? relative || "." : absolute;
		return shown.split(path.sep).join("/");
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
		if (code === "EISDIR") throw errors.pathIsFolder(plan.display(file.path));
		// A file where a folder should be gives ENOTDIR on macOS and Linux, ENOENT on Windows.
		if (code === "ENOENT" || code === "ENOTDIR") {
			await checkFolders(plan, file);
			return undefined;
		}
		throw errors.cannotWrite(plan.display(file.path), describeFsError(error));
	}
}

/** Fails if a file stands where one of the file's folders needs to be. */
async function checkFolders(plan: Plan, file: PlannedFile): Promise<void> {
	let folder = path.dirname(file.path);
	while (folder !== path.dirname(folder)) {
		const info = await stat(folder).catch(() => undefined);
		if (info?.isDirectory()) return;
		if (info)
			throw errors.pathUnderFile(plan.display(file.path), plan.display(folder));
		folder = path.dirname(folder);
	}
}

function toBuffer(contents: Contents): Buffer {
	return typeof contents === "string"
		? Buffer.from(contents, "utf8")
		: Buffer.from(contents);
}

const isBinary = (bytes: Buffer) => bytes.includes(0);

// Above this many line pairs, count changed lines without matching their order.
const EXACT_DIFF_LIMIT = 4_000_000;

/** Counts the lines a replacement would add and remove. */
export function measureChange(existing: Buffer, next: Buffer): Change {
	if (isBinary(existing) || isBinary(next)) return "binary";
	const before = splitLines(existing.toString("utf8"));
	const after = splitLines(next.toString("utf8"));
	const kept =
		before.length * after.length <= EXACT_DIFF_LIMIT
			? longestCommonRun(before, after)
			: sharedLineCount(before, after);
	return { added: after.length - kept, removed: before.length - kept };
}

/** Lines of a text file, not counting the empty one after a final newline. */
function splitLines(text: string): string[] {
	if (text === "") return [];
	return text.replace(/\r?\n$/, "").split(/\r?\n/);
}

/** Length of the longest common subsequence of lines. */
function longestCommonRun(a: string[], b: string[]): number {
	let previous = new Uint32Array(b.length + 1);
	let current = new Uint32Array(b.length + 1);
	for (const line of a) {
		for (let j = 1; j <= b.length; j++) {
			current[j] =
				line === b.at(j - 1)
					? (previous.at(j - 1) ?? 0) + 1
					: Math.max(previous.at(j) ?? 0, current.at(j - 1) ?? 0);
		}
		[previous, current] = [current, previous];
	}
	return previous.at(b.length) ?? 0;
}

/** Lines the two files share, ignoring order. Used for very large files. */
function sharedLineCount(a: string[], b: string[]): number {
	const counts = new Map<string, number>();
	for (const line of a) counts.set(line, (counts.get(line) ?? 0) + 1);
	let shared = 0;
	for (const line of b) {
		const left = counts.get(line) ?? 0;
		if (left > 0) {
			shared++;
			counts.set(line, left - 1);
		}
	}
	return shared;
}

/**
 * Works out what would happen to each file. In a terminal, asks before
 * replacing a file unless --force or --prefer-not was passed. Writes nothing.
 */
export async function decide(
	plan: Plan,
	options: WriteOptions,
	ctx: Context,
): Promise<Outcome[]> {
	const outcomes: Outcome[] = [];
	for (const file of plan.files) {
		const display = plan.display(file.path);
		const existing = await readExisting(plan, file);
		if (existing === undefined) {
			outcomes.push({ file, display, status: "new" });
			continue;
		}
		const next = toBuffer(file.contents);
		if (existing.equals(next)) {
			outcomes.push({ file, display, status: "unchanged" });
			continue;
		}
		if (file.saves || file.adds || file.edit) {
			outcomes.push({ file, display, status: "update" });
			continue;
		}
		const change = measureChange(existing, next);
		let status: Status;
		if (options.force) status = "replace";
		else if (options.preferNot || !ctx.prompter.interactive)
			status = "skipExists";
		else
			status = (await ctx.prompter.confirm({
				message: questions.replace(display, change),
			}))
				? "replace"
				: "skipDeclined";
		outcomes.push({ file, display, status, change });
	}
	return outcomes;
}

export function describe(outcomes: Outcome[], preferNot: boolean): string[] {
	return outcomes.map(({ file, display, status, change = "binary" }) => {
		const lines = preferNot ? report.dryRun : report.done;
		switch (status) {
			case "new":
				return file.adds
					? lines.newAdds(display, file.adds)
					: lines.new(display, file.saves);
			case "update":
				if (file.adds) return lines.updateAdds(display, file.adds);
				if (file.edit) return lines.updateEdit(display, file.edit);
				return lines.update(display, file.saves ?? []);
			case "replace":
				return lines.replace(display, change);
			case "skipDeclined":
				// A dry run never asks, so it never has a declined file.
				return preferNot
					? report.dryRun.skipExists(display)
					: report.done.skipDeclined(display);
			default:
				return lines[status](display);
		}
	});
}

export async function apply(outcomes: Outcome[]): Promise<void> {
	for (const { file, display, status } of outcomes) {
		if (status !== "new" && status !== "replace" && status !== "update")
			continue;
		try {
			await mkdir(path.dirname(file.path), { recursive: true });
			await writeFile(file.path, file.contents);
		} catch (error) {
			throw errors.cannotWrite(display, describeFsError(error));
		}
	}
}

/** Decides, writes unless --prefer-not, and prints one line per file. */
export async function run(
	plan: Plan,
	options: WriteOptions,
	ctx: Context,
): Promise<Outcome[]> {
	const preferNot = options.preferNot ?? false;
	const outcomes = await decide(plan, options, ctx);
	if (!preferNot) await apply(outcomes);
	for (const line of describe(outcomes, preferNot))
		ctx.stdout.write(`${line}\n`);
	return outcomes;
}
