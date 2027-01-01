// The next steps a command ends with: what to do, and the commands that do
// it, which Bartleby never runs. new, init, release, and retire also save
// theirs in .bartleby/next-steps/, because they can't run again to print the
// same ones.
import path from "node:path";
import type { Context } from "./context.js";
import { NEXT_STEPS_DIRECTORY, planBartlebyIgnore } from "./gitignore.js";
import { report } from "./messages.js";
import { Plan, type PlanOptions, runPlan } from "./plan.js";
import { shellQuote } from "./shell.js";
import { render } from "./templates.js";

/** One thing to do. */
export interface Step {
	text: string;
	/** The parts of the step, such as the settings to change. */
	list?: readonly string[];
	/** Lines of Markdown to copy. */
	markdown?: readonly string[];
	/** The commands to run, in order. */
	commands?: readonly string[];
	/** A page to open. */
	link?: string;
	/** A second part, such as another way to do it, or where to learn more. */
	more?: Omit<Step, "more">;
}

/**
 * A step as a terminal shows it, with everything below its text indented, and
 * a blank line before its second part.
 */
function shown(step: Step): string {
	const { text, list = [], markdown = [], commands = [], link, more } = step;
	const below = [...list, ...markdown, ...commands];
	if (link) below.push(link);
	const lines = [text, ...below.map((line) => `  ${line}`.trimEnd())];
	if (more) lines.push("", shown(more));
	return lines.join("\n");
}

/**
 * Prints each step after a blank line, leaving out the ones that don't apply.
 * If the project is above the directory that the command runs in, and a step
 * has commands, going to the project comes first.
 */
export function printSteps(steps: (Step | undefined)[], ctx: Context): void {
	const applies = steps.filter((step) => step !== undefined);
	const hasCommands = applies.some(
		({ commands, more }) => commands?.length || more?.commands?.length,
	);
	if (ctx.projectIsAbove && hasCommands)
		applies.unshift(report.goToProject(`cd ${shellQuote(ctx.cwd)}`));
	for (const step of applies) ctx.stdout.write(`\n${shown(step)}\n`);
}

/**
 * Plans NAME.md in .bartleby/next-steps/, for the project in `root`, and
 * returns its path as shown to the reader. `command` is the one the steps are
 * from, such as bartleby release. Replaces the steps from an earlier run
 * without asking, because they'd be out of date.
 */
export async function planSteps(
	plan: Plan,
	root: string,
	name: string,
	values: { title: string; command: string; steps: Step[] },
): Promise<string> {
	const file = path.join(root, NEXT_STEPS_DIRECTORY, `${name}.md`);
	// In the file, a step's second part looks like a step of its own.
	const parts = values.steps.flatMap((step) =>
		step.more ? [step, step.more] : [step],
	);
	const steps = parts.map(({ text, list, markdown, commands, link }) => ({
		text,
		list: list ?? null,
		markdown: markdown ?? null,
		commands: commands ?? null,
		link: link ?? null,
	}));
	const contents = await render("steps/next-steps.md.njk", {
		title: values.title,
		command: values.command,
		steps,
	});
	plan.edit(file, contents, report.replacesSteps);
	await planBartlebyIgnore(plan, root);
	return plan.display(file);
}

/** The most steps that init prints without saving them. new always has more. */
export const MOST_UNSAVED = 2;

/**
 * Ends new and init: prints the steps, and saves them in
 * .bartleby/next-steps/setup.md. If there are only one or two, saves nothing.
 * A dry run prints no steps. `command` is the one the steps are from, such as
 * bartleby new.
 */
export async function finishSetup(
	steps: Step[],
	{ root, command }: { root: string; command: string },
	options: Pick<PlanOptions, "dryRun" | "startAgain">,
	ctx: Context,
): Promise<void> {
	const shownSteps = [...steps];
	if (steps.length > MOST_UNSAVED) {
		const plan = new Plan(ctx.cwd);
		const title = "Next steps for this project";
		const values = { title, command, steps };
		const saved = await planSteps(plan, root, "setup", values);
		await runPlan(plan, options, ctx);
		shownSteps.push(report.stepsSaved(saved));
	}
	if (!options.dryRun) printSteps(shownSteps, ctx);
}
