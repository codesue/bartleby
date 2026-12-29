/** Exit codes: 0 for success, 1 for a Bartleby error, 2 for wrong usage. */
export const EXIT_OK = 0;
export const EXIT_ERROR = 1;
export const EXIT_USAGE = 2;

/**
 * An error Bartleby expects and can explain. Every one says what happened,
 * why, and what to do next. Create them through `errors` in messages/errors.ts.
 */
export class BartlebyError extends Error {
	constructor(
		readonly what: string,
		readonly why: string,
		readonly next: string,
		readonly exitCode: typeof EXIT_ERROR | typeof EXIT_USAGE = EXIT_ERROR,
	) {
		for (const [field, value] of Object.entries({ what, why, next })) {
			if (!value.trim())
				throw new TypeError(`BartlebyError needs a non-empty "${field}".`);
		}
		super(`${what}: ${why}.\n${next}`);
		this.name = "BartlebyError";
	}
}

/** Thrown when someone cancels a question. Nothing has been written at that point. */
export class CanceledError extends Error {
	constructor() {
		super("Canceled");
		this.name = "CanceledError";
	}
}

/**
 * Thrown when someone keeps a file that has to change with a setting. Nothing
 * has been written at that point.
 */
export class KeptFileError extends Error {
	constructor(
		/** The settings that would have changed. */
		readonly settings: string[],
		/** The file they kept. */
		readonly file: string,
		/** The files to change by hand to keep the edits in it. Empty if it has none. */
		readonly toEdit: string[],
	) {
		super("Kept a file");
		this.name = "KeptFileError";
	}
}

/** Thrown when bartleby check has reported problems, so the exit code is 1. There's nothing left to print. */
export class ProblemsFoundError extends Error {
	constructor() {
		super("Problems found");
		this.name = "ProblemsFoundError";
	}
}
