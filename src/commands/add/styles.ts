import { readdir } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, readProjectConfig, updateConfig } from "../../config.js";
import type { Context } from "../../context.js";
import { directoryValue } from "../../inputs.js";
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

/** The files that go next to fonts/. copy-buttons.js is one of them because its buttons need bartleby.css. */
const FILES = ["bartleby.css", "fonts.css", "copy-buttons.js"];

/**
 * Plans copies of the bundled styles and the script for Copy buttons in
 * `directory`, with the web fonts and their licenses in `directory`/fonts,
 * where fonts.css looks for them.
 */
export async function planStyles(plan: Plan, directory: string): Promise<Plan> {
	for (const file of FILES)
		plan.write(path.join(directory, file), await readAsset(file));
	for (const file of await fontFiles())
		plan.write(
			path.join(directory, "fonts", file),
			await readAsset("fonts", file),
		);
	return plan;
}

/**
 * Copies the bundled styles, fonts, and script into a project, and saves where
 * they are in bartleby.toml, so update finds them. Asks nothing.
 */
export async function addStyles(options: AddStylesOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	const directory = await directoryValue(
		"styles_directory",
		options.out,
		config,
		ctx.cwd,
		"styles",
	);
	const settings = updateConfig(config, { styles_directory: directory });
	const plan = await planStyles(new Plan(ctx.cwd), directory);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	return runAddPlan(plan, options, ctx);
}
