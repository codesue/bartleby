// The next steps for a project's GitHub repository, which new, init,
// add github, and add site print: create the repository if the project has no
// origin remote, or else set its description, website, and topics. add readme
// prints how to set the description. Bartleby asks git, not GitHub, whether
// there's a repository, so it needs no network.
import {
	listSetting,
	type ProjectConfig,
	type Settings,
	type TextSetting,
	textSetting,
} from "../config.js";
import type { Context } from "../context.js";
import { readGit } from "../git.js";
import { repositoryName } from "../github.js";
import { savedAddress } from "../inputs.js";
import { report } from "../messages.js";
import { shellQuote } from "../shell.js";
import { isTopic, savedTopics } from "../topics.js";

/** What a project's GitHub repository should say. */
export interface RepositoryDetails {
	/** The owner and name, such as you/project. */
	name: string;
	description?: string;
	website?: string;
	topics?: string[];
	/** Topics that were saved before and aren't in `topics`, so they may still be on GitHub. */
	removedTopics?: string[];
}

/** The settings that end up on GitHub. */
const DETAILS: (TextSetting | "topics")[] = [
	"repository",
	"tagline",
	"page_url",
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
		website: settings.page_url ?? savedAddress(config, "page_url"),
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
): string {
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
): string | undefined {
	const edit = editCommand(details);
	if (!edit) return undefined;
	return report.describeRepository(lead, edit.sets, edit.command);
}

/**
 * Prints what's left to do on GitHub for a project that already had files,
 * whose work you commit yourself. With no origin remote, that's creating the
 * repository. With one, it's setting the details, if any of the settings that
 * hold them are in `changed`, the ones the command saved.
 */
export async function printRepositorySteps(
	details: RepositoryDetails,
	changed: string[],
	root: string,
	ctx: Context,
): Promise<void> {
	const git = await readGit(root);
	if (!git?.hasOrigin) {
		const step = createStep(details, git ? "commit" : "init and commit");
		ctx.stdout.write(`${step}\n`);
		return;
	}
	if (!DETAILS.some((key) => changed.includes(key))) return;
	const step = describeStep(details, "Next");
	if (step) ctx.stdout.write(`${step}\n`);
}

/**
 * Prints how to set the repository's description, for a command that saves
 * the tagline and nothing else that's on GitHub. Prints nothing if the
 * tagline didn't change, or if the project has no origin remote.
 */
export async function printDescriptionStep(
	config: ProjectConfig,
	tagline: string,
	changed: string[],
	root: string,
	ctx: Context,
): Promise<void> {
	if (!changed.includes("tagline")) return;
	const name = savedName(config, {});
	if (!name) return;
	const git = await readGit(root);
	if (!git?.hasOrigin) return;
	const step = describeStep({ name, description: tagline }, "Next");
	if (step) ctx.stdout.write(`${step}\n`);
}
