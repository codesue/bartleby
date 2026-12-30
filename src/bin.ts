#!/usr/bin/env node
import { run } from "./cli.js";
import { createPrompter } from "./prompter.js";

/**
 * Ignores the error from a reader that stops early, such as head in
 * `bartleby release 0.1.0 | head`. The command still writes all its files, and
 * its exit code still shows how it went.
 */
function ignoreClosedPipe(error: NodeJS.ErrnoException): void {
	if (error.code !== "EPIPE") throw error;
}
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);

process.exitCode = await run(process.argv.slice(2), {
	cwd: process.cwd(),
	prompter: createPrompter(),
	stdout: process.stdout,
	stderr: process.stderr,
	now: new Date(),
});
