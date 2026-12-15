// Every message people see. Plain and specific, no jokes; see the voice guide.
import { BartlebyError, EXIT_USAGE } from "./errors.js";

export const tagline = "A copy clerk for your projects.";

export const help = {
	program: tagline,
	version: "Print the version number.",
	help: "Show help for a command.",
	afterError: "(Run bartleby --help to see the commands and options.)",
	preferNot: "Show what would be written, and write nothing.",
	force: "Replace files that already exist without asking.",
	add: {
		description: "Add one part of the Bartleby kit to a project.",
		styles: {
			description:
				"Add bartleby.css: the shared design tokens and base styles.",
			out: "Folder to write to. Defaults to the current folder.",
		},
	},
} as const;

/** How a file Bartleby would replace differs from what it would write. */
export type Change = { added: number; removed: number } | "binary";

/** "adds 3 lines and removes 12", or "changes its contents" for binary files. */
export function describeChange(change: Change): string {
	if (change === "binary") return "changes its contents";
	const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;
	const parts = [];
	if (change.added) parts.push(`adds ${lines(change.added)}`);
	if (change.removed) parts.push(`removes ${lines(change.removed)}`);
	// Only line endings or a final newline differ.
	return parts.join(" and ") || "changes only whitespace at line ends";
}

/** One line per planned file. `file` is the path as shown to the reader. */
export const report = {
	dryRun: {
		new: (file: string) => `Would write ${file} (new)`,
		replace: (file: string, change: Change) =>
			`Would replace ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Would leave ${file} as it is (no changes)`,
		skipExists: (file: string) =>
			`Would skip ${file} (exists; use --force to replace it)`,
	},
	done: {
		new: (file: string) => `Wrote ${file}`,
		replace: (file: string, change: Change) =>
			`Replaced ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Left ${file} as it is (no changes)`,
		skipExists: (file: string) =>
			`Skipped ${file} (exists; use --force to replace it)`,
		skipDeclined: (file: string) => `Skipped ${file} (you chose to keep it)`,
	},
	canceled: "Canceled. Nothing was written.",
} as const;

export const questions = {
	replace: (file: string, change: Change) =>
		`${file} already exists. Replacing it ${describeChange(change)}. Replace it?`,
} as const;

export const errors = {
	missingValue: (flag: string) =>
		new BartlebyError(
			`Missing a value for ${flag}`,
			"Bartleby only asks questions when it runs in a terminal",
			`Pass ${flag} with a value, or run the command in a terminal.`,
			EXIT_USAGE,
		),
	pathIsFolder: (file: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			"a folder with that name is already there",
			`Move or rename that folder, or pass --out to write somewhere else.`,
		),
	pathUnderFile: (file: string, parent: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			`${parent} is a file, so it can't hold other files`,
			`Move or rename ${parent}, or pass --out to write somewhere else.`,
		),
	cannotWrite: (file: string, reason: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			reason,
			"Check that you can write to that folder, then run the command again.",
		),
	missingAsset: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file} from the Bartleby package`,
			reason,
			"Reinstall Bartleby with npm install -g @codesue/bartleby, then run the command again.",
		),
} as const;

/** Turns a Node file system error into a short reason. */
export function describeFsError(error: unknown): string {
	const code = (error as NodeJS.ErrnoException | undefined)?.code;
	switch (code) {
		case "EACCES":
		case "EPERM":
			return "you don't have permission to write there";
		case "EROFS":
			return "the disk is read-only";
		case "ENOSPC":
			return "the disk is full";
		case "ENOENT":
			return "the file is missing";
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
