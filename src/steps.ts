// The next steps a command ends with: what to do, and the commands that do
// it, which Bartleby never runs. release and retire also save theirs in
// next-steps.md, because neither can run again to print them a second time.
import path from "node:path";
import type { Context } from "./context.js";
import { planBartlebyIgnore } from "./gitignore.js";
import { report } from "./messages.js";
import type { Plan } from "./plan.js";
import { render } from "./templates.js";

/** One thing to do. */
export interface Step {
	text: string;
	/** The commands to run, in order. */
	commands?: string[];
	/** A page to open. */
	link?: string;
	/** Another way to do it, such as publishing by hand. */
	instead?: { text: string; commands: string[] };
}

const STEPS_FILE = "next-steps.md";

/** A step as a terminal shows it, with its commands and link indented. */
function shown({ text, commands = [], link, instead }: Step): string {
	const lines = [text, ...commands.map((command) => `  ${command}`)];
	if (link) lines.push(`  ${link}`);
	if (instead) lines.push(shown(instead));
	return lines.join("\n");
}

/** Prints each step after a blank line, leaving out the ones that don't apply. */
export function printSteps(steps: (Step | undefined)[], ctx: Context): void {
	for (const step of steps) if (step) ctx.stdout.write(`\n${shown(step)}\n`);
}

/**
 * Plans next-steps.md in `directory`, inside .bartleby/drafts/, and returns its
 * path as shown to the reader. `command` is the one that prints the steps,
 * such as bartleby release. Steps left from an earlier run are replaced
 * without asking, because they'd be out of date.
 */
export async function planSteps(
	plan: Plan,
	directory: string,
	values: { title: string; command: string; steps: Step[] },
): Promise<string> {
	const file = path.resolve(plan.cwd, directory, STEPS_FILE);
	// In the file, another way to do a step is a paragraph and commands of its own.
	const steps = values.steps.flatMap(({ text, commands, link, instead }) => {
		const step = { text, commands: commands ?? null, link: link ?? null };
		return instead ? [step, { ...instead, link: null }] : [step];
	});
	const contents = await render("steps/next-steps.md.njk", {
		title: values.title,
		printedBy: values.command,
		steps,
	});
	plan.edit(file, contents, report.replacesSteps);
	await planBartlebyIgnore(plan, plan.cwd);
	return plan.display(file);
}
