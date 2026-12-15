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
}
