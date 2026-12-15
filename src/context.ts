import type { GlobalIgnore } from "./gitignore.js";
import type { Prompter } from "./prompter.js";

export interface Output {
	write(text: string): unknown;
}

/** Everything a command needs from the outside world, so tests can replace it. */
export interface Context {
	cwd: string;
	prompter: Prompter;
	stdout: Output;
	stderr: Output;
	/** The current time, fixed in tests. Used for the year in copyright notices. */
	now: Date;
	/** Finds the global gitignore. Tests replace it so they don't read the real one. */
	globalIgnore: () => Promise<GlobalIgnore>;
}
