// Addresses on GitHub, worked out from a project's repository.
import { pathToLink } from "./link-paths.js";

/** What GitHub allows in the name of an owner or a repository. A shell reads it as it is. */
const GITHUB_NAME = /^[\w.-]+$/;

/** The first two parts of the path in an address on GitHub, whatever is in them. */
function githubPath(
	repository: string,
): { owner: string; repo: string } | undefined {
	if (!URL.canParse(repository)) return undefined;
	const url = new URL(repository);
	if (!/^(www\.)?github\.com$/.test(url.hostname)) return undefined;
	const [owner, name] = url.pathname.split("/").filter(Boolean);
	const repo = name?.replace(/\.git$/, "");
	if (!owner || !repo) return undefined;
	return { owner, repo };
}

/**
 * True for an address on GitHub with a character that GitHub doesn't allow in
 * a name, such as the semicolon in https://github.com/you/project;ls.
 */
export function hasInvalidName(repository: string): boolean {
	const names = githubPath(repository);
	if (!names) return false;
	return !GITHUB_NAME.test(names.owner) || !GITHUB_NAME.test(names.repo);
}

/**
 * The owner and name in a GitHub repository's address, such as you and
 * project in https://github.com/you/project. Undefined for a repository
 * anywhere else, or one whose names GitHub doesn't allow, because the names go
 * in commands that people paste.
 */
function githubRepository(
	repository: string,
): { owner: string; repo: string } | undefined {
	if (hasInvalidName(repository)) return undefined;
	return githubPath(repository);
}

/**
 * A GitHub repository's owner and name as gh takes them, such as you/project.
 * Undefined for a repository anywhere else.
 */
export function repositoryName(repository: string): string | undefined {
	const github = githubRepository(repository);
	if (!github) return undefined;
	return `${github.owner}/${github.repo}`;
}

/**
 * A GitHub repository's page, such as https://github.com/you/project, without
 * a .git or anything else after its name. Undefined for a repository anywhere
 * else.
 */
export function repositoryPage(repository: string): string | undefined {
	const name = repositoryName(repository);
	if (!name) return undefined;
	return `https://github.com/${name}`;
}

/** A repository as package.json writes it: you/project, or github:you/project. */
const SHORT_REPOSITORY = /^(?:github:)?([\w.-]+\/[\w.-]+)$/;

/** A GitHub repository's address, over https, git, or ssh. */
const REPOSITORY_ADDRESS =
	/^(?:git\+)?(?:(?:https?|git|ssh):\/\/(?:[^@/]+@)?|git@)(?:www\.)?github\.com[/:]([\w.-]+\/[\w.-]+)/;

/**
 * The owner and name of a GitHub repository, such as you/project, from an
 * address such as git@github.com:you/project.git. Undefined for a repository
 * anywhere else.
 */
export function nameFromAddress(address: string): string | undefined {
	return REPOSITORY_ADDRESS.exec(address)?.[1]?.replace(/\.git$/, "");
}

/**
 * The repository in package.json, which is text or an object with a url:
 * `written` as the file has it, or undefined if it has none, and `name`, such
 * as you/project, if it's on GitHub.
 */
export function packageRepositoryName(value: unknown): {
	written?: string;
	name?: string;
} {
	const url =
		typeof value === "object" && value !== null && "url" in value
			? value.url
			: value;
	if (typeof url !== "string" || !url.trim()) return {};
	const written = url.trim();
	const name = SHORT_REPOSITORY.exec(written)?.[1] ?? nameFromAddress(written);
	return { written, name };
}

/**
 * The GitHub Pages address for a GitHub repository, such as
 * https://you.github.io/project/ for https://github.com/you/project.
 * Undefined for a repository anywhere else.
 */
export function pagesAddress(repository: string): string | undefined {
	const github = githubRepository(repository);
	if (!github) return undefined;
	const host = `${github.owner.toLowerCase()}.github.io`;
	// A repository named you.github.io publishes at the root.
	if (github.repo.toLowerCase() === host) return `https://${host}/`;
	return `https://${host}/${github.repo}/`;
}

/** True for an address on github.io, which is always on GitHub Pages. */
export function isPagesAddress(address: string): boolean {
	return new URL(address).hostname.endsWith(".github.io");
}

/**
 * The address of a file on GitHub, such as
 * https://github.com/you/project/blob/main/LICENSE for its page, or raw/main
 * for the file itself. `ref` is the tag or branch to get it from. Undefined for
 * a repository anywhere else, where a file's address could take any form.
 */
export function fileLink(
	repository: string,
	file: string,
	view: "blob" | "raw",
	ref = "main",
): string | undefined {
	const github = githubRepository(repository);
	if (!github) return undefined;
	return `https://github.com/${github.owner}/${github.repo}/${view}/${ref}/${pathToLink(file)}`;
}

/**
 * The page for a release on GitHub, such as
 * https://github.com/you/project/releases/tag/v0.1.0. Undefined for a
 * repository anywhere else, where a release's address could take any form.
 */
export function releaseLink(
	repository: string,
	version: string,
): string | undefined {
	const github = githubRepository(repository);
	if (!github) return undefined;
	return `https://github.com/${github.owner}/${github.repo}/releases/tag/v${version}`;
}
