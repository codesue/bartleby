// The next steps for a project's GitHub repository, which new, init,
// add github, and add site print: create the repository if the project has no
// origin remote, or else set its description, website, and topics. add readme
// and add social-preview print how to set only what they change. Bartleby asks
// git, not GitHub, whether there's a repository, so it needs no network.
import path from "node:path";
import {
	listSetting,
	type ProjectConfig,
	type Settings,
	type TextSetting,
	textSetting,
} from "../config.js";
import { readGit } from "../git.js";
import { repositoryName } from "../github.js";
import { savedAddress } from "../inputs.js";
import { report } from "../messages.js";
import { type Outcome, wroteNewFile } from "../plan.js";
import { shellQuote } from "../shell.js";
import type { Step } from "../steps.js";
import { isTopic, savedTopics } from "../topics.js";
import { SECURITY_FILE } from "./project-files.js";

/** What a project's GitHub repository should have. */
export interface RepositoryDetails {
	/** The owner and name, such as you/project. */
	name: string;
	description?: string;
	website?: string;
	topics?: string[];
	/** Topics that were saved before and aren't in `topics`, so they might still be on GitHub. */
	removedTopics?: string[];
}

/** The settings that end up on GitHub. */
const DETAILS: (TextSetting | "topics")[] = [
	"repository",
	"tagline",
	"site_url",
	"topics",
];

/** The owner and name of the project's GitHub repository, or undefined if it isn't on GitHub. */
function savedName(
	config: ProjectConfig,
	settings: Settings,
): string | undefined {
	const repository = settings.repository ?? savedAddress(config, "repository");
	return repository && repositoryName(repository);
}

/**
 * The repository's details from the `settings` a command is about to save,
 * then from bartleby.toml. Undefined if the project isn't on GitHub. Call it
 * before writing anything, because a saved value it can't use is an error.
 */
export function repositoryDetails(
	config: ProjectConfig,
	settings: Settings,
): RepositoryDetails | undefined {
	const name = savedName(config, settings);
	if (!name) return undefined;
	const topics = settings.topics ?? savedTopics(config) ?? [];
	const before = listSetting(config, "topics") ?? [];
	return {
		name,
		description: settings.tagline ?? textSetting(config, "tagline"),
		website: settings.site_url ?? savedAddress(config, "site_url"),
		topics,
		// A topic that GitHub wouldn't accept can't be there.
		removedTopics: before.filter(
			(topic) => isTopic(topic) && !topics.includes(topic),
		),
	};
}

/** The gh repo edit command that sets the details, and the names of what it sets. Undefined if there's nothing to set. */
function editCommand(
	details: RepositoryDetails,
): { command: string; sets: string[] } | undefined {
	const { name, description, website } = details;
	const { topics = [], removedTopics = [] } = details;
	const command = [`gh repo edit ${name}`];
	const sets: string[] = [];
	if (description) {
		sets.push("description");
		command.push(`--description ${shellQuote(description)}`);
	}
	if (website) {
		sets.push("website");
		command.push(`--homepage ${shellQuote(website)}`);
	}
	if (topics.length > 0 || removedTopics.length > 0) sets.push("topics");
	if (topics.length > 0) command.push(`--add-topic ${topics.join(",")}`);
	if (removedTopics.length > 0)
		command.push(`--remove-topic ${removedTopics.join(",")}`);
	if (sets.length === 0) return undefined;
	return { command: command.join(" "), sets };
}

/**
 * The step that creates the repository, pushes to it, and sets its details,
 * for a project with no origin remote. One command creates it and another
 * sets the details, so the second also works for a repository that's on
 * GitHub already.
 */
export function createStep(
	details: RepositoryDetails,
	before: "nothing" | "commit" | "init and commit",
): Step {
	const { name } = details;
	const commands = [`gh repo create ${name} --private --source . --push`];
	// A new repository has no old topics to remove.
	const edit = editCommand({ ...details, removedTopics: [] });
	if (edit) commands.push(edit.command);
	return report.createRepository(before, commands, [
		`git remote add origin https://github.com/${name}.git`,
		"git push -u origin main",
	]);
}

/** The step that sets the details of a repository that exists, or undefined if there are none. */
export function describeStep(
	details: RepositoryDetails,
	lead: "Next" | "Then",
): Step | undefined {
	const edit = editCommand(details);
	if (!edit) return undefined;
	return report.describeRepository(lead, edit.sets, edit.command);
}

/**
 * What's left to do on GitHub for a project that already had files, whose
 * work you commit yourself. With no origin remote, that's creating the
 * repository, after starting one in git if there's none. With one, it's setting
 * the details, if any of the settings that hold them are in `changed`, the ones
 * the command saved. `afterCommit` is true when a step that commits comes first.
 */
export async function existingProjectSteps(
	details: RepositoryDetails,
	changed: string[],
	root: string,
	afterCommit = false,
): Promise<(Step | undefined)[]> {
	const git = await readGit(root);
	if (!git)
		return [report.startRepository, createStep(details, "init and commit")];
	if (!git.origin)
		return [createStep(details, afterCommit ? "nothing" : "commit")];
	if (!DETAILS.some((key) => changed.includes(key))) return [];
	return [describeStep(details, afterCommit ? "Then" : "Next")];
}

/**
 * How to turn on private vulnerability reporting, when the plan wrote a
 * security policy where there was none. The policy links to the report form,
 * which GitHub has only with that setting on.
 */
export function reportingStep(
	{ name }: RepositoryDetails,
	outcomes: Outcome[],
	root: string,
): Step | undefined {
	if (!wroteNewFile(outcomes, path.join(root, SECURITY_FILE))) return undefined;
	return report.reportPrivately(SECURITY_FILE, name);
}

/**
 * How to set the repository's description and website, for a command that saves
 * the tagline or the site's address and doesn't set up the repository. Covers
 * only the ones in `changed`. Undefined if neither changed, or if the project
 * has no origin remote.
 */
export async function detailsStep(
	config: ProjectConfig,
	{ tagline, site_url }: Settings,
	changed: string[],
	lead: "Next" | "Then",
	root: string,
): Promise<Step | undefined> {
	const description = changed.includes("tagline") ? tagline : undefined;
	const website = changed.includes("site_url") ? site_url : undefined;
	if (!description && !website) return undefined;
	const name = savedName(config, {});
	if (!name) return undefined;
	const git = await readGit(root);
	if (!git?.origin) return undefined;
	return describeStep({ name, description, website }, lead);
}
