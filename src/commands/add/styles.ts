import { readdir } from "node:fs/promises";
import path from "node:path";
import type { Context } from "../../context.js";
import { publicFolder } from "../../files.js";
import { assetPath, readAsset } from "../../paths.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";

export interface AddStylesOptions extends WriteOptions {
	out?: string;
}

/** The web fonts and their licenses. The OTF is only for drawing icons. */
async function fontFiles(): Promise<string[]> {
	const files = await readdir(assetPath("fonts"));
	return files.filter((file) => /\.(woff2|txt)$/.test(file)).sort();
}

/**
 * Plans copies of the bundled bartleby.css and fonts.css in `folder`, with
 * the web fonts and their licenses in `folder`/fonts, where fonts.css looks
 * for them.
 */
export async function planStyles(plan: Plan, folder: string): Promise<Plan> {
	plan
		.write(path.join(folder, "bartleby.css"), await readAsset("bartleby.css"))
		.write(path.join(folder, "fonts.css"), await readAsset("fonts.css"));
	for (const file of await fontFiles())
		plan.write(
			path.join(folder, "fonts", file),
			await readAsset("fonts", file),
		);
	return plan;
}

/** Copies the bundled styles and fonts into a project. Asks nothing. */
export async function addStyles(options: AddStylesOptions, ctx: Context) {
	const out = options.out ?? (await publicFolder(ctx.cwd, "styles"));
	const plan = await planStyles(new Plan(ctx.cwd), out);
	return runAddPlan(plan, options, ctx);
}
