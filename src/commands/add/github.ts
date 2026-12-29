import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { projectDetails } from "../../details.js";
import { checkMissing, projectOffers, repositoryValue } from "../../inputs.js";
import { type License, projectLicense } from "../../license.js";
import { questions, report, warnings } from "../../messages.js";
import {
	type Outcome,
	Plan,
	runAddPlan,
	type WriteOptions,
	wroteNewFile,
} from "../../plan.js";
import {
	detectRegistries,
	ecosystems,
	parseRegistries,
	REGISTRIES,
	REGISTRY_LABELS,
	type Registry,
	savedRegistries,
	sortRegistries,
} from "../../registries.js";
import { printSteps, type Step } from "../../steps.js";
import { render } from "../../templates.js";
import { parseTopics, topicsValue } from "../../topics.js";
import { otherPublishers, PUBLISH_WORKFLOW } from "../../workflows.js";
import { lockStep } from "../lock.js";
import { existingProjectSteps, repositoryDetails } from "../repository.js";

export interface AddGithubOptions extends WriteOptions {
	repository?: string;
	registries?: string;
	topics?: string;
}

/**
 * The registries from --registries, then from bartleby.toml, then from a
 * question that starts with the detected ones ticked. Outside a terminal,
 * the detected ones.
 */
export async function registriesValue(
	flag: string | undefined,
	config: ProjectConfig,
	root: string,
	ctx: Context,
): Promise<Registry[]> {
	if (flag !== undefined) return parseRegistries(flag);

	const saved = savedRegistries(config);
	if (saved !== undefined) return saved;

	const detected = await detectRegistries(root);
	if (!ctx.prompter.interactive) return detected;
	const answer = await ctx.prompter.multiselect<Registry>({
		message: questions.registries,
		flag: "--registries",
		options: REGISTRIES.map((value) => ({
			value,
			...REGISTRY_LABELS[value],
		})),
		initialValues: detected,
	});
	return sortRegistries(answer);
}

/** The files `add github` writes, in .github/. */
export const GITHUB_FILES = [
	"ISSUE_TEMPLATE/bug.md",
	"ISSUE_TEMPLATE/idea.md",
	"PULL_REQUEST_TEMPLATE.md",
	"dependabot.yml",
];

/**
 * Plans the issue templates, the pull request template, and dependabot.yml
 * in `root`/.github, and the workflow that publishes to `registries`, if
 * there are any.
 */
export async function planGithub(
	plan: Plan,
	root: string,
	registries: Registry[],
	license: License | undefined,
): Promise<Plan> {
	const github = path.join(root, ".github");
	const values = {
		license: license ?? null,
		ecosystems: ecosystems(registries),
	};
	for (const file of GITHUB_FILES)
		plan.write(
			path.join(github, file),
			await render(`repo/.github/${file}.njk`, values),
		);
	if (registries.length > 0)
		plan.write(
			path.join(root, PUBLISH_WORKFLOW),
			await render(`repo/${PUBLISH_WORKFLOW}.njk`, { registries }),
		);
	return plan;
}

/**
 * Warns about each workflow other than publish.yml that also publishes to
 * one of `registries`, since Bartleby never deletes a file.
 */
export async function warnOtherPublishers(
	root: string,
	registries: readonly Registry[],
	ctx: Context,
): Promise<void> {
	for (const { workflow, registries: shared } of await otherPublishers(
		root,
		registries,
	)) {
		const labels = shared.map((registry) => REGISTRY_LABELS[registry].label);
		ctx.stderr.write(
			`${warnings.otherPublisher(workflow, labels, PUBLISH_WORKFLOW)}\n`,
		);
	}
}

/** True when the plan wrote publish.yml where there was none, so publishing still needs setting up. */
export function wroteNewPublishWorkflow(
	outcomes: Outcome[],
	root: string,
): boolean {
	return wroteNewFile(outcomes, path.join(root, PUBLISH_WORKFLOW));
}

/**
 * Writes .github/ and saves the repository, registries, and topics in
 * bartleby.toml. Warns about any other workflow that publishes to the same
 * registries. Prints how to create the GitHub repository, or set its details.
 */
export async function addGithub(options: AddGithubOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	// Check the flags before asking anything.
	if (options.registries !== undefined) parseRegistries(options.registries);
	if (options.topics !== undefined) parseTopics(options.topics);
	const license = await projectLicense(config, ctx.cwd);
	const saved = textSetting(config, "repository");
	await checkMissing(
		{ "--repository": options.repository ?? saved },
		ctx,
		projectOffers(options, config, ctx.cwd),
	);
	const repository = await repositoryValue(
		options.repository,
		config,
		ctx.cwd,
		ctx,
	);
	const registries = await registriesValue(
		options.registries,
		config,
		ctx.cwd,
		ctx,
	);
	const { keywords } = await projectDetails(ctx.cwd);
	const topics = await topicsValue(options.topics, config, ctx, keywords);
	const values = { repository, registries, topics };
	const github = repositoryDetails(config, values);
	const settings = updateConfig(config, values);
	const plan = await planGithub(
		new Plan(ctx.cwd),
		ctx.cwd,
		registries,
		license,
	);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	await warnOtherPublishers(ctx.cwd, registries, ctx);
	const outcomes = await runAddPlan(plan, options, ctx);
	if (options.dryRun) return;
	const steps: (Step | undefined)[] = [];
	if (github)
		steps.push(
			...(await existingProjectSteps(github, settings.changed, ctx.cwd)),
			await lockStep(outcomes, ctx.cwd),
		);
	if (wroteNewPublishWorkflow(outcomes, ctx.cwd))
		steps.push(report.publishNext(registries));
	printSteps(steps, ctx);
}
