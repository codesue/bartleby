// The topics on a project's GitHub repository, saved as topics in
// bartleby.toml. GitHub decides which ones it accepts:
// https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics
import { CONFIG_FILE, listSetting, type ProjectConfig } from "./config.js";
import type { Context } from "./context.js";
import { errors, problems, questions } from "./messages.js";
import { slugify } from "./slug.js";

/** The most topics a repository can have. */
export const TOPIC_LIMIT = 20;

/** The longest topic, in characters. */
export const TOPIC_LENGTH = 50;

/** Whether GitHub accepts `value` as a topic. */
export function isTopic(value: string): boolean {
	return value.length <= TOPIC_LENGTH && /^[a-z0-9][a-z0-9-]*$/.test(value);
}

/** The names in a list such as "css, Fonts", in lowercase and without repeats. */
function splitTopics(value: string): string[] {
	const names = value
		.split(",")
		.map((name) => name.trim().toLowerCase())
		.filter(Boolean);
	return [...new Set(names)];
}

/** Parses --topics: names separated by commas, or "none". */
export function parseTopics(value: string): string[] {
	const topics = splitTopics(value);
	if (topics.length === 1 && topics[0] === "none") return [];
	if (topics.length === 0) throw errors.invalidTopic(value);
	const unusable = topics.find((topic) => !isTopic(topic));
	if (unusable !== undefined) throw errors.invalidTopic(unusable);
	if (topics.length > TOPIC_LIMIT) throw errors.tooManyTopics(topics.length);
	return topics;
}

/** The topics saved in bartleby.toml, or undefined if none are saved. One that GitHub wouldn't accept is an error. */
export function savedTopics(config: ProjectConfig): string[] | undefined {
	const saved = listSetting(config, "topics");
	if (saved === undefined) return undefined;
	const unusable = saved.find((topic) => !isTopic(topic));
	if (unusable !== undefined) throw errors.badSavedTopic(CONFIG_FILE, unusable);
	if (saved.length > TOPIC_LIMIT)
		throw errors.tooManySavedTopics(CONFIG_FILE, saved.length);
	return saved;
}

/**
 * A package's keywords as topics, so "Node.js" becomes node-js. Leaves out
 * keywords that GitHub wouldn't accept even then, and any past the limit.
 */
export function topicsFromKeywords(keywords: string[]): string[] {
	const topics = new Set(keywords.map(slugify).filter(isTopic));
	return [...topics].slice(0, TOPIC_LIMIT);
}

/** Shown under the question about topics while it's asked. */
function topicsProblem(value: string): string | undefined {
	const topics = splitTopics(value);
	const unusable = topics.find((topic) => !isTopic(topic));
	if (unusable !== undefined) return problems.notTopic(unusable);
	if (topics.length > TOPIC_LIMIT) return problems.tooManyTopics;
	return undefined;
}

/**
 * The topics from --topics, then from bartleby.toml, or else, in a terminal,
 * from a question that can be left empty and offers the package's `keywords`.
 * Undefined if Bartleby can't ask.
 */
export async function topicsValue(
	flagValue: string | undefined,
	config: ProjectConfig,
	ctx: Context,
	keywords: string[] = [],
): Promise<string[] | undefined> {
	if (flagValue !== undefined) return parseTopics(flagValue);
	const saved = savedTopics(config);
	if (saved !== undefined) return saved;
	if (!ctx.prompter.interactive) return undefined;
	const answer = await ctx.prompter.text({
		message: questions.topics,
		flag: "--topics",
		setting: "topics",
		placeholder: questions.topicsHint,
		initialValue: topicsFromKeywords(keywords).join(", ") || undefined,
		validate: topicsProblem,
	});
	return splitTopics(answer);
}
