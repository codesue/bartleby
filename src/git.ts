// Reads the project's git state. For bartleby release: which branch it's on,
// whether that branch has an upstream, whether a branch exists, whether a
// file is staged, and which tags there are. For new, init, add github, and
// add site: whether there's an origin remote. For the question about the
// repository: the address of that remote. For the question about the author:
// the name in your git settings. For bartleby retire: the branch,
// whether a release branch exists, and whether the final release has a tag.
// For bartleby add, init, and update: whether git could bring back a file
// that Bartleby is about to replace. Bartleby only reads git. It never runs a
// command that changes anything, and prints those for you instead.
import { execFile } from "node:child_process";
import path from "node:path";

interface GitResult {
	/** True when git exited with 0. */
	ok: boolean;
	/** The exit code, or undefined when git couldn't run. */
	code: number | undefined;
	stdout: string;
}

/** Runs a git command in `root`, reading its exit code and output. */
function git(root: string, args: string[]): Promise<GitResult> {
	return new Promise((resolve) => {
		execFile("git", args, { cwd: root }, (error, stdout) => {
			const code = error ? error.code : 0;
			resolve({
				ok: !error,
				code: typeof code === "number" ? code : undefined,
				stdout: String(stdout).trim(),
			});
		});
	});
}

export interface GitState {
	/** The current branch, or undefined on a detached HEAD. */
	branch: string | undefined;
	/** True when the current branch has an upstream, so git push needs no -u. */
	hasUpstream: boolean;
	/** The address of the remote named origin, or undefined if there's none. With one, the project is probably on GitHub already. */
	origin: string | undefined;
	/** True when the branch exists here or on origin. */
	hasBranch: (name: string) => Promise<boolean>;
	/** True when the file has staged changes. */
	isStaged: (file: string) => Promise<boolean>;
	/** True when the tag exists here. */
	hasTag: (name: string) => Promise<boolean>;
	/** The names of every tag here. */
	tags: () => Promise<string[]>;
}

/** The git state of the repository `root` is in, or undefined if it isn't in one or git isn't installed. */
export async function readGit(root: string): Promise<GitState | undefined> {
	const inside = await git(root, ["rev-parse", "--is-inside-work-tree"]);
	if (!inside.ok || inside.stdout !== "true") return undefined;
	const branch = await git(root, ["branch", "--show-current"]);
	const upstream = await git(root, [
		"rev-parse",
		"--abbrev-ref",
		"--symbolic-full-name",
		"@{upstream}",
	]);
	const origin = await git(root, ["remote", "get-url", "origin"]);
	const refExists = async (ref: string) =>
		(await git(root, ["rev-parse", "--verify", "--quiet", ref])).ok;
	return {
		branch: branch.stdout || undefined,
		hasUpstream: upstream.ok,
		origin: origin.ok ? origin.stdout : undefined,
		hasBranch: async (name) =>
			(await refExists(`refs/heads/${name}`)) ||
			(await refExists(`refs/remotes/origin/${name}`)),
		// git diff --quiet exits with 1 when there are differences.
		isStaged: async (file) =>
			(await git(root, ["diff", "--cached", "--quiet", "--", file])).code === 1,
		hasTag: (name) => refExists(`refs/tags/${name}`),
		tags: async () => {
			const format = "--format=%(refname:strip=2)";
			const listed = await git(root, ["for-each-ref", format, "refs/tags"]);
			return listed.stdout.split("\n");
		},
	};
}

/** The name git puts on your commits in `directory`, or undefined if it isn't set or git isn't installed. */
export async function gitName(directory: string): Promise<string | undefined> {
	const name = await git(directory, ["config", "user.name"]);
	return name.stdout || undefined;
}

/**
 * Whether git could bring back an existing file after it's replaced. It could
 * if the file is "committed". A file that git ignores can't be committed, so
 * it's kept apart from an "untracked" one.
 */
export type FileState =
	"committed" | "changed" | "untracked" | "ignored" | "noRepository";

/** The state of the file at the absolute path `file`. */
export async function fileState(file: string): Promise<FileState> {
	const status = await git(path.dirname(file), [
		"status",
		"--porcelain",
		"--ignored",
		"--",
		path.basename(file),
	]);
	if (!status.ok) return "noRepository";
	if (status.stdout === "") return "committed";
	if (status.stdout.startsWith("??")) return "untracked";
	if (status.stdout.startsWith("!!")) return "ignored";
	return "changed";
}
