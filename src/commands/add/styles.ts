import path from "node:path";
import type { Context } from "../../context.js";
import { readAsset } from "../../paths.js";
import { Plan, runPlan, type WriteOptions } from "../../plan.js";

export interface AddStylesOptions extends WriteOptions {
	out?: string;
}

/** Plans a copy of the bundled bartleby.css in `folder`. */
export async function planStyles(plan: Plan, folder: string): Promise<Plan> {
	return plan.write(
		path.join(folder, "bartleby.css"),
		await readAsset("bartleby.css"),
	);
}

/** Copies the bundled bartleby.css into a project. Asks nothing. */
export async function addStyles(options: AddStylesOptions, ctx: Context) {
	const plan = await planStyles(new Plan(ctx.cwd), options.out ?? ".");
	return runPlan(plan, options, ctx);
}
