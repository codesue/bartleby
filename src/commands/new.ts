import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	type Settings,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { likelyAuthor, type ProjectDetails } from "../details.js";
import { exists } from "../files.js";
import { readGit } from "../git.js";
import {
	checkMissing,
	missingFlags,
	type Needs,
	projectOffers,
	suggestedFlags,
} from "../inputs.js";
import { licenseFromFlag, planLicense } from "../license.js";
import {
	answerProblems,
	errors,
	questions,
	report,
	suggestions,
} from "../messages.js";
import { Plan, runPlan } from "../plan.js";
import { parseRegistries } from "../registries.js";
import { shellQuote } from "../shell.js";
import { finishSetup, type Step } from "../steps.js";
import { render } from "../templates.js";
import { parseTopics, topicsValue } from "../topics.js";
import { FIRST_VERSION } from "../versions.js";
import { type DocsValues, docsSteps } from "./add/docs.js";
import { registriesValue } from "./add/github.js";
import {
	type AddSiteOptions,
	checkSiteFlags,
	mainSiteValues,
	pageValues,
	planSite,
	siteNeeds,
	siteSettings,
	warnSiteValues,
} from "./add/site.js";
import { publishSteps, workflowSteps } from "./pages.js";
import {
	docsDirectory,
	planChangelog,
	planDocs,
	planGithub,
	planNewSecurity,
	planReadme,
} from "./project-files.js";
import {
	createStep,
	describeStep,
	type RepositoryDetails,
	reportingStep,
	repositoryDetails,
} from "./repository.js";

/** It writes only into an empty directory, so there's nothing for --force to replace. */
export interface NewOptions extends Omit<AddSiteOptions, "force"> {
	registries?: string;
	topics?: string;
	license?: string;
}

/**
 * The directory from the argument, or from a question in a terminal, which
 * offers the current directory if it's empty. Outside a terminal, the error for
 * a missing path also names what's missing from `needs`.
 */
async function chooseDirectory(
	argument: string | undefined,
	needs: Needs,
	options: NewOptions,
	config: ProjectConfig,
	details: ProjectDetails,
	ctx: Context,
): Promise<string> {
	if (argument !== undefined) {
		// An empty path would be the current directory, which you'd name with ".".
		if (!argument.trim()) throw errors.invalidPath(argument);
		return argument;
	}
	const offersCurrent = await isEmpty(ctx.cwd);
	if (!ctx.prompter.interactive) {
		const missing = missingFlags(needs);
		const root = offersCurrent ? ctx.cwd : undefined;
		const offers = projectOffers(options, config, root, details);
		throw errors.missingArgument(
			"path",
			offersCurrent ? "bartleby new ." : "bartleby new demo",
			ctx.prompter.noInput,
			missing,
			suggestions.flags(await suggestedFlags(missing, offers)),
		);
	}
	return ctx.prompter.text({
		message: questions.path,
		flag: "path",
		placeholder: offersCurrent
			? questions.currentPathHint(path.basename(ctx.cwd))
			: questions.pathHint,
		defaultValue: offersCurrent ? "." : undefined,
		validate: (value) => (value.trim() ? undefined : answerProblems.notPath),
	});
}

/**
 * What an empty directory can still hold: the repository in a clone of an empty
 * one, and the file Finder leaves in a directory it opens.
 */
const NOT_FILES = [".git", ".DS_Store"];

/** Whether the directory `root` has none of your files in it. */
async function isEmpty(root: string): Promise<boolean> {
	const names = await readdir(root);
	return names.every((name) => NOT_FILES.includes(name));
}

/** Fails unless `root` is missing or an empty directory. */
async function checkEmpty(root: string, shown: string): Promise<void> {
	const info = await stat(root).catch(() => undefined);
	if (!info) return;
	if (!info.isDirectory()) throw errors.directoryIsFile(shown);
	if (!(await isEmpty(root))) throw errors.directoryNotEmpty(shown);
}

/**
 * The steps that put the new project on GitHub: commit it, then create its
 * repository. In a clone, which has an origin remote, push to that instead,
 * and set the repository's details. `github` is undefined for a project that
 * isn't on GitHub, which gets only the git steps.
 */
async function newProjectSteps(
	root: string,
	shown: string,
	github: RepositoryDetails | undefined,
	ctx: Context,
): Promise<(Step | undefined)[]> {
	// Without .git here, git would answer for a repository this directory is in.
	const starts = !(await exists(path.join(root, ".git")));
	const git = starts ? undefined : await readGit(root);
	const pushes = git?.origin !== undefined;

	const commands: string[] = [];
	if (root !== ctx.cwd) commands.push(`cd ${shellQuote(shown)}`);
	if (starts) commands.push("git init -b main");
	commands.push("git add .", 'git commit -m "chore: start the project"');
	if (pushes) commands.push("git push -u origin main");

	const commit = report.firstCommit({ starts, pushes }, commands);
	if (!github) return [commit];
	if (pushes) return [commit, describeStep(github, "Then")];
	return [commit, createStep(github, "nothing")];
}

/**
 * Makes a new project directory with a README, changelog, project page, docs,
 * Pages workflow, and .github/, plus .gitignore and bartleby.toml, and LICENSE
 * only with --license. The styles and favicons come with the page, from build
 * site.
 */
export async function newProject(
	directoryArgument: string | undefined,
	options: NewOptions,
	ctx: Context,
) {
	// Check the flags before asking anything.
	const license =
		options.license === undefined
			? undefined
			: licenseFromFlag(options.license);
	if (options.registries !== undefined) parseRegistries(options.registries);
	if (options.topics !== undefined) parseTopics(options.topics);
	await checkSiteFlags(options);

	const config: ProjectConfig = { raw: {} };
	const needs = siteNeeds(options, config);
	// Read in the current directory, because the new one might not exist yet.
	const details = { author: await likelyAuthor(ctx.cwd) };
	ctx.prompter.startSteps(
		missingFlags({
			path: directoryArgument,
			...needs,
			"--topics": options.topics,
			"--registries": options.registries,
		}),
	);
	const directory = await chooseDirectory(
		directoryArgument,
		needs,
		options,
		config,
		details,
		ctx,
	);
	const root = path.resolve(ctx.cwd, directory);
	const plan = new Plan(ctx.cwd);
	const shown = plan.display(root);
	await checkEmpty(root, shown);

	await checkMissing(needs, ctx, projectOffers(options, config, root, details));
	const main = await mainSiteValues(options, config, root, ctx, details);
	const topics = await topicsValue(options.topics, config, ctx);
	const registries = await registriesValue(
		options.registries,
		config,
		root,
		ctx,
	);
	const site = await pageValues(main, options, config, ctx);
	ctx.prompter.endSteps();
	await warnSiteValues(site, options, ctx);

	const { readme } = site;
	const docs: DocsValues = {
		directory: docsDirectory(config),
		name: readme.name,
		summary: readme.summary,
	};

	await planReadme(plan, root, readme, license, ctx);
	await planChangelog(plan, root, readme.name, registries);
	if (license) await planLicense(plan, root, license, readme.author, ctx);
	// Before the page, so the files in .github/ stay together in what it prints.
	await planDocs(plan, root, docs);
	await planSite(plan, root, site);
	await planGithub(plan, root, registries, license);
	await planNewSecurity(plan, root, site.repository);
	plan.write(
		path.join(root, ".gitignore"),
		await render("repo/.gitignore.njk", {}),
	);
	const values: Settings = {
		...siteSettings(site),
		docs_directory: docs.directory,
		registries,
		topics,
		license: license?.id,
		version: FIRST_VERSION,
	};
	const settings = updateConfig(config, values);
	plan.update(
		path.join(root, CONFIG_FILE),
		settings.contents,
		settings.changed,
	);

	const runOptions = { dryRun: options.dryRun, startAgain: "delete" } as const;
	const outcomes = await runPlan(plan, runOptions, ctx);
	const github = repositoryDetails(config, values);
	const isOnGithub = github !== undefined;
	const steps = [
		...(await newProjectSteps(root, shown, github, ctx)),
		...(await workflowSteps(site.siteUrl, isOnGithub, outcomes, root)),
		...docsSteps(root, docs, settings.changed, outcomes, false),
		...(await publishSteps(config, site.siteUrl, outcomes, root)),
	];
	// The directory was empty, so there's no package.json yet.
	if (registries.includes("npm")) steps.push(report.packageNext(FIRST_VERSION));
	if (registries.length > 0) steps.push(report.publishNext(registries));
	if (github) steps.push(reportingStep(github, outcomes, root));
	await finishSetup(
		steps.filter((step) => step !== undefined),
		{ root, command: "bartleby new" },
		runOptions,
		ctx,
	);
}
