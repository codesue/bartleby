// Compares a file with what Bartleby would write in its place: how many lines
// change, and which.
import type { Change } from "./messages.js";

/** A line of a comparison: kept, removed from the existing file, or added by the new one. */
export interface DiffLine {
	kind: "kept" | "removed" | "added";
	text: string;
}

// Above this many line pairs, count changed lines without matching their order.
const EXACT_DIFF_LIMIT = 4_000_000;

/** How many unchanged lines to show around each change. */
const CONTEXT_LINES = 3;

const isBinary = (bytes: Buffer) => bytes.includes(0);

/** Lines of a text file, not counting the empty one after a final newline. */
function splitLines(bytes: Buffer): string[] {
	const text = bytes.toString("utf8");
	if (text === "") return [];
	return text.replace(/\r?\n$/, "").split(/\r?\n/);
}

const isLarge = (before: string[], after: string[]) =>
	before.length * after.length > EXACT_DIFF_LIMIT;

/** Matches the lines in order, keeping as many as it can. */
function compareLines(before: string[], after: string[]): DiffLine[] {
	// kept[i][j] is the most lines that before, from line i, and after, from line j, can share.
	const kept = Array.from(
		{ length: before.length + 1 },
		() => new Uint32Array(after.length + 1),
	);
	const sharedFrom = (i: number, j: number) => kept[i]?.[j] ?? 0;
	for (let i = before.length - 1; i >= 0; i--) {
		const row = kept[i];
		if (!row) continue;
		for (let j = after.length - 1; j >= 0; j--) {
			if (before[i] === after[j]) row[j] = sharedFrom(i + 1, j + 1) + 1;
			else row[j] = Math.max(sharedFrom(i + 1, j), sharedFrom(i, j + 1));
		}
	}

	const lines: DiffLine[] = [];
	let i = 0;
	let j = 0;
	while (i < before.length || j < after.length) {
		const old = before[i];
		const next = after[j];
		if (old !== undefined && old === next) {
			lines.push({ kind: "kept", text: old });
			i++;
			j++;
		} else if (
			old !== undefined &&
			(next === undefined || sharedFrom(i + 1, j) >= sharedFrom(i, j + 1))
		) {
			lines.push({ kind: "removed", text: old });
			i++;
		} else {
			lines.push({ kind: "added", text: next ?? "" });
			j++;
		}
	}
	return lines;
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

/** Counts the lines a replacement would add and remove. */
export function measureChange(existing: Buffer, next: Buffer): Change {
	if (isBinary(existing) || isBinary(next)) return "binary";
	const before = splitLines(existing);
	const after = splitLines(next);
	if (isLarge(before, after)) {
		const shared = sharedLineCount(before, after);
		return { added: after.length - shared, removed: before.length - shared };
	}
	const lines = compareLines(before, after);
	return {
		added: lines.filter((line) => line.kind === "added").length,
		removed: lines.filter((line) => line.kind === "removed").length,
	};
}

/**
 * The lines a replacement would change, in groups, each with a few unchanged
 * lines around it. Undefined when there are no lines to show: the file is
 * binary or very large, or only its line endings change.
 */
export function changedLines(
	existing: Buffer,
	next: Buffer,
): DiffLine[][] | undefined {
	if (isBinary(existing) || isBinary(next)) return undefined;
	const before = splitLines(existing);
	const after = splitLines(next);
	if (isLarge(before, after)) return undefined;

	const lines = compareLines(before, after);
	const groups: DiffLine[][] = [];
	let shownTo = 0;
	for (const [at, line] of lines.entries()) {
		if (line.kind === "kept") continue;
		const start = Math.max(at - CONTEXT_LINES, shownTo);
		const end = Math.min(at + CONTEXT_LINES + 1, lines.length);
		const added = lines.slice(start, end);
		const group = groups.at(-1);
		if (group && start === shownTo) group.push(...added);
		else groups.push(added);
		shownTo = Math.max(shownTo, end);
	}
	return groups.length > 0 ? groups : undefined;
}
