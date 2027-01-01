// Compares a file with what Bartleby would write in its place: how many lines
// change, and which.
import { structuredPatch } from "diff";
import type { Change } from "./messages.js";

/** A line of a comparison: kept, removed from the existing file, or added by the new one. */
export interface DiffLine {
	kind: "kept" | "removed" | "added";
	text: string;
}

/** How many unchanged lines to show around each change. */
const CONTEXT_LINES = 3;

const KINDS = { " ": "kept", "-": "removed", "+": "added" } as const;

const isBinary = (bytes: Buffer) => bytes.includes(0);

/** The text with Unix line endings and one final newline, so neither counts as a change. */
function normalize(bytes: Buffer): string {
	const text = bytes.toString("utf8").replaceAll("\r\n", "\n");
	return text === "" || text.endsWith("\n") ? text : `${text}\n`;
}

/** The lines that differ, in groups, each with a few unchanged lines around it. */
function compare(existing: Buffer, next: Buffer): DiffLine[][] {
	const before = normalize(existing);
	const after = normalize(next);
	const options = { context: CONTEXT_LINES };
	const patch = structuredPatch("", "", before, after, "", "", options);
	return patch.hunks.map(({ lines }) =>
		lines.map((line) => ({
			kind: KINDS[line[0] as keyof typeof KINDS],
			text: line.slice(1),
		})),
	);
}

/** Counts the lines a replacement would add and remove. */
export function measureChange(existing: Buffer, next: Buffer): Change {
	if (isBinary(existing) || isBinary(next)) return "binary";
	const lines = compare(existing, next).flat();
	return {
		added: lines.filter((line) => line.kind === "added").length,
		removed: lines.filter((line) => line.kind === "removed").length,
	};
}

/**
 * The lines a replacement would change, in groups, each with a few unchanged
 * lines around it. Undefined when there are no lines to show: the file is
 * binary, or only its line endings change.
 */
export function changedLines(
	existing: Buffer,
	next: Buffer,
): DiffLine[][] | undefined {
	if (isBinary(existing) || isBinary(next)) return undefined;
	const groups = compare(existing, next);
	return groups.length > 0 ? groups : undefined;
}
