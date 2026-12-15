#!/usr/bin/env node
import { run } from "./cli.js";
import { findGlobalIgnore } from "./gitignore.js";
import { createPrompter } from "./prompter.js";

process.exitCode = await run(process.argv.slice(2), {
	cwd: process.cwd(),
	prompter: createPrompter(),
	stdout: process.stdout,
	stderr: process.stderr,
	now: new Date(),
	globalIgnore: () => findGlobalIgnore(),
});
