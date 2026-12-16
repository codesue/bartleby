import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import {
	CONFIG_FILE,
	FIRST_VERSION,
	type ProjectConfig,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { addDraftsCommand } from "../gitignore.js";
import { type License, licenseFromFlag } from "../license.js";
import { errors, problems, questions, report } from "../messages.js";
import { Plan, run, type WriteOptions } from "../plan.js";
import { parseRegistries } from "../registries.js";
import { render } from "../templates.js";
import { planChangelog } from "./add/changelog.js";
import { planGithub, registriesValue } from "./add/github.js";
import { iconValues, planIcon } from "./add/icon.js";
import {
	authorWebsiteValue,
	type ReadmeOptions,
	readmeValues,
	renderReadme,
} from "./add/readme.js";
import { planStyles } from "./add/styles.js";

export interface NewOptions extends ReadmeOptions, WriteOptions {
	authorWebsite?: string;
	initial?: string;
	accent?: string;
	registries?: string;
	license?: string;
}

/** The folder from the argument, or from a question in a terminal. */
async function chooseFolder(
	argument: string | undefined,
	ctx: Context,
): Promise<string> {
	if (argument !== undefined) return argument;
	if (!ctx.prompter.interactive)
		throw errors.missingArgument("path", "bartleby new demo");
	return ctx.prompter.text({
		message: questions.path,
		flag: "path",
		placeholder: questions.pathHint,
		validate: (value) => (value.trim() ? undefined : problems.notPath),
	});
}

/** Fails unless `root` is missing or an empty folder. */
async function checkEmpty(root: string, shown: string): Promise<void> {
	const info = await stat(root).catch(() => undefined);
	if (!info) return;
	if (!info.isDirectory()) throw errors.folderIsFile(shown);
	if ((await readdir(root)).length > 0) throw errors.folderNotEmpty(shown);
}

/** Plans LICENSE with the current year and the author. */
async function planLicense(
	plan: Plan,
	root: string,
	license: License,
	author: string,
	ctx: Context,
): Promise<Plan> {
	return plan.write(
		path.join(root, "LICENSE"),
		await render(license.template, { year: ctx.now.getFullYear(), author }),
	);
}

const SAFE_PATH = /^[\w./-]+$/;

/**
 * Makes a new project folder with every part `add` can write, plus
 * .gitignore and .bartleby.toml, and LICENSE only with --license.
 */
export async function newProject(
	folderArgument: string | undefined,
	options: NewOptions,
	ctx: Context,
) {
	// Check the flags before asking anything.
	const license =
		options.license === undefined
			? undefined
			: licenseFromFlag(options.license);
	if (options.registries !== undefined) parseRegistries(options.registries);

	const folder = await chooseFolder(folderArgument, ctx);
	const root = path.resolve(ctx.cwd, folder);
	const plan = new Plan(ctx.cwd);
	const shown = plan.display(root);
	await checkEmpty(root, shown);

	const config: ProjectConfig = { raw: {} };
	const readme = await readmeValues(options, config, root, ctx);
	const authorWebsite = await authorWebsiteValue(
		options.authorWebsite,
		config,
		ctx,
	);
	const icon = await iconValues(
		options.initial,
		options.accent,
		config,
		readme.name,
		ctx,
		"--initial",
	);
	const registries = await registriesValue(
		options.registries,
		config,
		root,
		ctx,
	);
	const global = await ctx.globalIgnore();

	plan.write(
		path.join(root, "README.md"),
		await renderReadme(readme, license, ctx),
	);
	await planChangelog(plan, root, readme.name);
	if (license) await planLicense(plan, root, license, readme.author, ctx);
	await planStyles(plan, root);
	planIcon(plan, path.join(root, "icons"), icon, ctx);
	await planGithub(plan, root, registries, license);
	if (!global.ignoresDrafts)
		plan.write(
			path.join(root, ".gitignore"),
			await render("repo/.gitignore.njk", {}),
		);
	const settings = updateConfig(config, {
		...readme,
		author_website: authorWebsite,
		initial: icon.initial,
		accent: icon.accent.setting,
		registries,
		license: license?.id,
		version: FIRST_VERSION,
	});
	plan.update(
		path.join(root, CONFIG_FILE),
		settings.contents,
		settings.changed,
	);

	const preferNot = options.preferNot ?? false;
	await run(plan, options, ctx);

	const gitignore = plan.display(path.join(root, ".gitignore"));
	const notes = global.ignoresDrafts
		? [
				preferNot
					? report.gitignoreWouldLeaveOut(gitignore)
					: report.gitignoreLeftOut(gitignore),
			]
		: [report.globalIgnoreTip(addDraftsCommand(global))];
	if (!preferNot) {
		const steps =
			root === ctx.cwd
				? []
				: [`cd ${SAFE_PATH.test(shown) ? shown : `"${shown}"`}`];
		notes.push(report.nextSteps([...steps, "git init"]));
	}
	for (const note of notes) ctx.stdout.write(`${note}\n`);
}
