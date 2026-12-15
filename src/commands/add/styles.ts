import path from "node:path";
import type { Context } from "../../context.js";
import { readAsset } from "../../paths.js";
import { Plan, run, type WriteOptions } from "../../plan.js";

export interface AddStylesOptions extends WriteOptions {
	out?: string;
}

/** Copies the bundled bartleby.css into a project. Asks nothing. */
export async function addStyles(options: AddStylesOptions, ctx: Context) {
	const contents = await readAsset("bartleby.css");
	const plan = new Plan(ctx.cwd).write(
		path.join(options.out ?? ".", "bartleby.css"),
		contents,
	);
	return run(plan, options, ctx);
}
