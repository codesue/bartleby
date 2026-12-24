import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, type ProjectConfig, updateConfig } from "../config.js";
import type { Context } from "../context.js";
import { exists, README_FILE } from "../files.js";
import { licenseFromFlag, planLicense } from "../license.js";
import { errors, problems, questions, report } from "../messages.js";
import { Plan, runPlan } from "../plan.js";
import { parseRegistries } from "../registries.js";
import { shellQuote } from "../shell.js";
import { render } from "../templates.js";
import { FIRST_VERSION } from "../versions.js";
import { planChangelog } from "./add/changelog.js";
import { planGithub, registriesValue } from "./add/github.js";
import { renderReadme } from "./add/readme.js";
import {
	type AddSiteOptions,
	planSite,
	siteSettings,
	siteValues,
} from "./add/site.js";

/** It writes only into an empty folder, so there's nothing for --force to replace. */
export interface NewOptions extends Omit<AddSiteOptions, "force"> {
	registries?: string;
	license?: string;
}

/** The folder from the argument, or from a question in a terminal. */
async function chooseFolder(
	argument: string | undefined,
	ctx: Context,
): Promise<string> {
	if (argument !== undefined) {
		// An empty path would be the current folder, which you'd name with ".".
		if (!argument.trim()) throw errors.invalidPath(argument);
		return argument;
	}
	if (!ctx.prompter.interactive)
		throw errors.missingArgument(
			"path",
			"bartleby new demo",
			ctx.prompter.noInput,
		);
	return ctx.prompter.text({
		message: questions.path,
		flag: "path",
		placeholder: questions.pathHint,
		validate: (value) => (value.trim() ? undefined : problems.notPath),
	});
}

/**
 * What an empty folder can still hold: the repository in a clone of an empty
 * one, and the file Finder leaves in a folder it opens.
 */
const NOT_FILES = [".git", ".DS_Store"];

/** Fails unless `root` is missing or an empty folder. */
async function checkEmpty(root: string, shown: string): Promise<void> {
	const info = await stat(root).catch(() => undefined);
	if (!info) return;
	if (!info.isDirectory()) throw errors.folderIsFile(shown);
	const names = await readdir(root);
	if (names.some((name) => !NOT_FILES.includes(name)))
		throw errors.folderNotEmpty(shown);
}

/**
 * Makes a new project folder with a README, changelog, project page, Pages
 * workflow, and .github/, plus .gitignore and bartleby.toml, and LICENSE only
 * with --license. The styles and favicons come with the page, from build site.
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
	const site = await siteValues(options, config, root, ctx);
	const { readme } = site;
	const registries = await registriesValue(
		options.registries,
		config,
		root,
		ctx,
	);

	plan.write(
		path.join(root, README_FILE),
		await renderReadme(readme, license, ctx),
	);
	await planChangelog(plan, root, readme.name, registries);
	if (license) await planLicense(plan, root, license, readme.author, ctx);
	await planSite(plan, root, site);
	await planGithub(plan, root, registries, license);
	plan.write(
		path.join(root, ".gitignore"),
		await render("repo/.gitignore.njk", {}),
	);
	const settings = updateConfig(config, {
		...siteSettings(site),
		registries,
		license: license?.id,
		version: FIRST_VERSION,
	});
	plan.update(
		path.join(root, CONFIG_FILE),
		settings.contents,
		settings.changed,
	);

	await runPlan(plan, { dryRun: options.dryRun }, ctx);
	if (options.dryRun) return;
	if (!(await exists(path.join(root, ".git")))) {
		const steps = root === ctx.cwd ? [] : [`cd ${shellQuote(shown)}`];
		ctx.stdout.write(`${report.nextSteps([...steps, "git init -b main"])}\n`);
	}
	ctx.stdout.write(`${report.pagesNext}\n`);
	if (registries.length > 0) ctx.stdout.write(`${report.publishNext}\n`);
}
