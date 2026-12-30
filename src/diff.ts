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

/**
 * Counts the lines that two files can share, for every pair of places to start
 * from. The function it returns takes a line of each file, and returns the most
 * lines that `before`, from line i, and `after`, from line j, can share.
 */
function countShared(
	before: string[],
	after: string[],
): (i: number, j: number) => number {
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
	return sharedFrom;
}

/** Matches the lines in order, keeping as many as it can. */
function compareLines(before: string[], after: string[]): DiffLine[] {
	const sharedFrom = countShared(before, after);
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

/** Where a path that's at x and y ends up in `before` once it passes the lines that match, which cost nothing. */
function pastMatches(
	before: string[],
	after: string[],
	x: number,
	y: number,
): number {
	let matched = 0;
	while (
		x + matched < before.length &&
		y + matched < after.length &&
		before[x + matched] === after[y + matched]
	)
		matched++;
	return x + matched;
}

/**
 * The fewest lines to add and remove to turn one file into the other, from
 * Myers' O(ND) algorithm. It takes the fewest steps when little has changed.
 */
function fewestChanges(before: string[], after: string[]): number {
	// A path is at x lines into before and y lines into after. Its diagonal is
	// x - y: removing a line moves it up one, and adding a line moves it down one.
	// reached[diagonal + offset] is the largest x any path has reached there.
	const offset = after.length + 1;
	const reached = new Int32Array(before.length + after.length + 3);
	const reachedOn = (diagonal: number) => reached[diagonal + offset] ?? 0;
	/** The largest x that one more change reaches on a diagonal. */
	const afterChange = (diagonal: number, changes: number) => {
		const afterAdding = reachedOn(diagonal + 1);
		const afterRemoving = reachedOn(diagonal - 1) + 1;
		if (diagonal === -changes) return afterAdding;
		if (diagonal === changes) return afterRemoving;
		return Math.max(afterAdding, afterRemoving);
	};

	let lowest = 0;
	let highest = 0;
	for (let changes = 0; ; changes++) {
		let nextLowest = lowest - 1;
		let nextHighest = highest + 1;
		for (let diagonal = lowest; diagonal <= highest; diagonal += 2) {
			const start = afterChange(diagonal, changes);
			const x = pastMatches(before, after, start, start - diagonal);
			reached[diagonal + offset] = x;

			const beforeDone = x === before.length;
			const afterDone = x - diagonal === after.length;
			if (beforeDone && afterDone) return changes;
			// At the end of one file, only the other's lines are left. Diagonals
			// farther out can't be shorter, so skip them. This keeps the work
			// within the limit when one file is much longer than the other.
			if (afterDone) nextLowest = diagonal + 1;
			if (beforeDone) {
				nextHighest = diagonal - 1;
				break;
			}
		}
		lowest = nextLowest;
		highest = nextHighest;
	}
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
	// Changes are added + removed, and after.length - before.length is added - removed.
	const changes = fewestChanges(before, after);
	const longer = after.length - before.length;
	return { added: (changes + longer) / 2, removed: (changes - longer) / 2 };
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
