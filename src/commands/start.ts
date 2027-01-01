import { readdir, stat } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, type ProjectConfig, updateConfig } from "../config.js";
import type { Context } from "../context.js";
import { likelyAuthor } from "../details.js";
import { exists } from "../files.js";
import { readGit } from "../git.js";
import { checkMissing, projectOffers } from "../inputs.js";
import { type KnownLicense, LICENSES, licenseFromFlag } from "../license.js";
import { questions, report } from "../messages.js";
import { type Outcome, Plan, runPlan } from "../plan.js";
import { shellQuote } from "../shell.js";
import { finishSetup, type Step } from "../steps.js";
import { render } from "../templates.js";
import { FIRST_VERSION } from "../versions.js";
import { docsSteps } from "./add/docs.js";
import { warnSiteValues } from "./add/site.js";
import {
	type Adding,
	CHOICES,
	type Choice,
	checkValues,
	type InitOptions,
	type InitValues,
	initNeeds,
	initValues,
	parseChoices,
	planChosen,
	questionFlags,
	withPage,
} from "./choices.js";
import { lockStep } from "./lock.js";
import { publishSteps, workflowSteps } from "./pages.js";
import {
	createStep,
	describeStep,
	type RepositoryDetails,
	reportingStep,
	repositoryDetails,
} from "./repository.js";

/** What starts ticked, and what a script gets without --add: all but the docs. */
const DEFAULT_CHOICES: Choice[] = ["readme", "changelog", "github", "site"];

/**
 * What an empty directory can still hold: the repository in a clone of an empty
 * one, and the file Finder leaves in a directory it opens.
 */
const NOT_FILES = [".git", ".DS_Store"];

/** Whether `root` is missing, or has none of your files in it. */
export async function isEmpty(root: string): Promise<boolean> {
	const info = await stat(root).catch(() => undefined);
	if (!info) return true;
	const names = await readdir(root);
	return names.every((name) => NOT_FILES.includes(name));
}

/** What to put in the project: from --add, or from a question in a terminal. */
async function chooseFiles(
	flag: string | undefined,
	ctx: Context,
): Promise<Choice[]> {
	if (flag !== undefined) return parseChoices(flag);
	if (!ctx.prompter.interactive) return DEFAULT_CHOICES;
	const answer = await ctx.prompter.multiselect<Choice>({
		message: questions.add,
		flag: "--add",
		options: CHOICES.map((value) => ({
			value,
			...questions.addChoices[value],
		})),
		initialValues: DEFAULT_CHOICES,
	});
	return CHOICES.filter((choice) => answer.includes(choice));
}

/** The license from a question in a terminal, which starts at none. */
async function askLicense(ctx: Context): Promise<KnownLicense | undefined> {
	if (!ctx.prompter.interactive) return undefined;
	const { none, noneHint } = questions.newLicenseChoices;
	const answer = await ctx.prompter.select({
		message: questions.newLicense,
		flag: "--license",
		options: [
			{ value: "none", label: none, hint: noneHint },
			...LICENSES.map(({ id, title }) => ({ value: id, label: title })),
		],
		initialValue: "none",
	});
	return answer === "none" ? undefined : licenseFromFlag(answer);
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

/** What to do after the files are written, from the first commit to the first release. */
async function startSteps(
	{ root, config, chosen }: Adding,
	{ settings, site, docs, registries }: InitValues,
	changed: string[],
	outcomes: Outcome[],
	ctx: Context,
): Promise<Step[]> {
	const github = repositoryDetails(config, settings);
	const isOnGithub = github !== undefined;
	const shown = new Plan(ctx.cwd).display(root);
	const steps = await newProjectSteps(root, shown, github, ctx);
	if (site)
		steps.push(
			...(await workflowSteps(site.siteUrl, isOnGithub, outcomes, root)),
		);
	else if (isOnGithub) steps.push(await lockStep(outcomes, root));
	// The steps for the docs end with how to preview both.
	if (docs) steps.push(...docsSteps(root, docs, changed, outcomes, false));
	else if (site) steps.push(report.previewPage);
	if (site) {
		const isReleased = chosen.includes("changelog");
		steps.push(
			...(await publishSteps(config, site.siteUrl, outcomes, root, isReleased)),
		);
	}
	if (chosen.includes("github")) {
		// The directory was empty, so there's no package.json yet.
		if (registries.includes("npm"))
			steps.push(report.packageNext(FIRST_VERSION));
		if (registries.length > 0) steps.push(report.publishNext(registries));
	}
	if (github) steps.push(reportingStep(github, outcomes, root));
	return steps.filter((step) => step !== undefined);
}

/**
 * Starts a project in an empty directory, or one that doesn't exist yet, with
 * what you choose: a README, changelog, GitHub files, project page, and docs.
 * It always gets .gitignore and bartleby.toml. The styles and favicons come
 * with the page, from build site.
 */
export async function startProject(
	root: string,
	options: InitOptions,
	ctx: Context,
): Promise<void> {
	const fromFlag = await checkValues(options);
	const picked = await chooseFiles(options.add, ctx);
	if (picked.length === 0) {
		ctx.prompter.endSteps();
		ctx.stdout.write(`${report.nothingChosen}\n`);
		return;
	}
	const chosen = await withPage(picked, options, root, ctx);
	const license = fromFlag ?? (await askLicense(ctx));

	const config: ProjectConfig = { raw: {} };
	// Read in the current directory, because the new one might not exist yet.
	const details = { author: await likelyAuthor(ctx.cwd) };
	await checkMissing(
		initNeeds(options, config, chosen, license !== undefined),
		ctx,
		projectOffers(options, config, root, details),
	);
	const licenses = { added: license, toWrite: license, named: undefined };
	const adding = { root, config, options, chosen, details, licenses };
	ctx.prompter.startSteps(questionFlags(adding));
	const values = await initValues(adding, ctx);
	ctx.prompter.endSteps();
	const { settings, site } = values;
	if (site) await warnSiteValues(site, options, ctx);

	const plan = new Plan(ctx.cwd);
	await planChosen(plan, adding, values, license, false, ctx);
	plan.write(
		path.join(root, ".gitignore"),
		await render("repo/.gitignore.njk", {}),
	);
	// Only a project with a changelog has releases, so the others need no version.
	if (chosen.includes("changelog")) settings.version = FIRST_VERSION;
	const { contents, changed } = updateConfig(config, settings);
	plan.update(path.join(root, CONFIG_FILE), contents, changed);

	const runOptions = { dryRun: options.dryRun, startAgain: "delete" } as const;
	const outcomes = await runPlan(plan, runOptions, ctx);
	const steps = await startSteps(adding, values, changed, outcomes, ctx);
	const setup = { root, command: "bartleby init" };
	await finishSetup(steps, setup, runOptions, ctx);
}
