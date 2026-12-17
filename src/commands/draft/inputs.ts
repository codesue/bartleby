// What drafts are made from: flags checked before anything is asked, and the
// questions asked for flags that weren't passed.
import { CONFIG_FILE, type ProjectConfig, textSetting } from "../../config.js";
import type { Context } from "../../context.js";
import { errors, problems, questions } from "../../messages.js";
import { lineProblem } from "../../prompter.js";
import { formatVersion, parseVersion } from "../../semver.js";
import { slugify } from "../../slug.js";
import { isWebsite, websiteProblem } from "../add/readme.js";

/** Checks a YYYY-MM-DD date, which must be a real day. */
export function parseDate(value: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
	if (!match) throw errors.invalidDate(value);
	const [year, month, day] = match.slice(1).map(Number) as [
		number,
		number,
		number,
	];
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
		throw errors.invalidDate(value);
	return match[0];
}

/** Today's date where you are, as YYYY-MM-DD. Never the UTC date. */
export function localDate(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, "0");
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Tags separated by commas, trimmed, without empty or repeated ones. */
export function parseTags(value: string): string[] {
	const tags = value
		.split(",")
		.map((tag) => tag.trim())
		.filter(Boolean);
	return [...new Set(tags)];
}

/** A flag's value, trimmed. Empty or multi-line values are errors. */
export function lineFlag(flag: string, value: string): string {
	const problem = lineProblem(value);
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
}

/** A title or subject from its flag. The file name comes from it, so it needs a letter or digit. */
export function slugFlag(flag: string, value: string): string {
	const text = lineFlag(flag, value);
	if (!slugify(text)) throw errors.emptySlug(text);
	return text;
}

/** Shown under a title or subject while it's asked. */
export function slugProblem(value: string): string | undefined {
	const problem = lineProblem(value);
	if (problem) return problems[problem];
	return slugify(value) ? undefined : problems.noSlug;
}

/** A release, such as 0.1.0, from --release-version. Candidates and dev versions are errors. */
export function releaseFlag(value: string): string {
	const parsed = parseVersion(value);
	if (!parsed) throw errors.invalidVersion(value.trim());
	const version = formatVersion(parsed);
	if (parsed.stage !== "release")
		throw errors.notARelease(
			version,
			formatVersion({ ...parsed, stage: "release", number: 0 }),
		);
	return version;
}

/** Shown under the release version while it's asked. */
export function releaseProblem(value: string): string | undefined {
	const parsed = parseVersion(value);
	if (!parsed) return problems.notVersion;
	return parsed.stage === "release" ? undefined : problems.notRelease;
}

/** The repository from --repository. */
export function repositoryFlag(value: string): string {
	const flag = "--repository";
	const problem = websiteProblem(value);
	if (problem === "notWebsite")
		throw errors.invalidRepository(flag, value.trim());
	if (problem) throw errors.invalidValue(flag, problem);
	return value.trim();
}

/** The repository from .bartleby.toml, or a question if it isn't saved. */
export async function repositoryValue(
	config: ProjectConfig,
	ctx: Context,
): Promise<string> {
	const saved = textSetting(config, "repository");
	if (saved !== undefined) {
		if (!isWebsite(saved))
			throw errors.badSavedValue(
				CONFIG_FILE,
				"repository",
				saved,
				"a full web address that starts with https:// or http://",
			);
		return saved;
	}
	const answer = await ctx.prompter.text({
		message: questions.repository,
		flag: "--repository",
		placeholder: questions.repositoryHint,
		validate: (value) => {
			const problem = websiteProblem(value);
			if (problem === "notWebsite") return problems.notRepository;
			return problem && problems[problem];
		},
	});
	return answer.trim();
}

/** The page for a release's notes, such as https://github.com/you/project/releases/tag/v0.1.0. */
export function releaseLink(repository: string, version: string): string {
	const base = repository.replace(/\/+$/, "").replace(/\.git$/, "");
	return `${base}/releases/tag/v${version}`;
}

/** The list items in a changelog section, as plain text: no backticks, link targets or emphasis. */
export function plainChanges(markdown: string): string[] {
	return markdown
		.split(/\r?\n/)
		.flatMap((line) => /^[-*+]\s+(.*)$/.exec(line)?.slice(1) ?? [])
		.map((item) =>
			item
				.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
				.replace(/`([^`]*)`/g, "$1")
				.replace(/(\*\*|__)(.*?)\1/g, "$2")
				.trim(),
		);
}

/** Characters as people count them, so an emoji or accented letter counts once. */
export function characterCount(text: string): number {
	const segments = new Intl.Segmenter().segment(text);
	return [...segments].length;
}
