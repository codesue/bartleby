import type { Prompter } from "./prompter.js";

export interface Output {
	write(text: string): unknown;
}

/** Everything a command needs from the outside world, so tests can replace it. */
export interface Context {
	/** The project's directory. In init, the directory to start from, or the project it adds to. */
	cwd: string;
	/** The path to `cwd`, for a step that goes there, when the command runs in another directory. */
	projectPath?: string;
	prompter: Prompter;
	stdout: Output;
	stderr: Output;
	/** The current time, fixed in tests. Used for dates, and for the year in copyright notices. */
	now: Date;
}
