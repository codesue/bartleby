import { readdir } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, readProjectConfig, updateConfig } from "../../config.js";
import type { Context } from "../../context.js";
import { exists } from "../../files.js";
import { directoryValue } from "../../inputs.js";
import { report } from "../../messages.js";
import { assetPath, readAsset } from "../../paths.js";
import {
	displayPath,
	type Outcome,
	Plan,
	runAddPlan,
	type WriteOptions,
} from "../../plan.js";
import { shellQuote } from "../../shell.js";
import { printSteps, type Step } from "../../steps.js";

export interface AddStylesOptions extends WriteOptions {
	out?: string;
}

/** True for a font that pages load. The OTF is only for drawing icons. */
export function isWebFont(file: string): boolean {
	return file.endsWith(".woff2");
}

/** The web fonts and their licenses. */
async function fontFiles(): Promise<string[]> {
	const files = await readdir(assetPath("fonts"));
	return files
		.filter((file) => isWebFont(file) || file.endsWith(".txt"))
		.sort();
}

/** The fonts that add styles wrote before 0.4.0, which split them into smaller files. */
const OLD_FONTS = [
	"HankenGrotesk-Italic.woff2",
	"HankenGrotesk.woff2",
	"IBMPlexMono-Medium.woff2",
	"IBMPlexMono-Regular.woff2",
];

/**
 * The fonts from an earlier Bartleby that are still in `directory`/fonts, as
 * absolute paths, leaving out any that `fontsCss`, the text of fonts.css, uses.
 */
export async function oldFonts(
	directory: string,
	fontsCss: string,
): Promise<string[]> {
	const found: string[] = [];
	for (const file of OLD_FONTS) {
		if (fontsCss.includes(`fonts/${file}`)) continue;
		const font = path.join(directory, "fonts", file);
		if (await exists(font)) found.push(font);
	}
	return found;
}

/**
 * The step that deletes the old fonts, after a command replaces a fonts.css
 * that used them. Undefined if there are none.
 */
export async function oldFontsStep(
	outcomes: Outcome[],
	root: string,
): Promise<Step | undefined> {
	const commands: string[] = [];
	for (const { file, status } of outcomes) {
		if (status !== "replace" || path.basename(file.path) !== "fonts.css")
			continue;
		const fonts = await oldFonts(
			path.dirname(file.path),
			String(file.contents),
		);
		for (const font of fonts)
			commands.push(`rm ${shellQuote(displayPath(root, font))}`);
	}
	if (commands.length === 0) return undefined;
	return report.oldFonts(commands);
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
	const outcomes = await runAddPlan(plan, options, ctx);
	if (!options.dryRun) printSteps([await oldFontsStep(outcomes, ctx.cwd)], ctx);
	return outcomes;
}
