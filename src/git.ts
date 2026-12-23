// Reads the project's git state. For bartleby release: which branch it's on,
// whether that branch has an upstream, whether a branch exists, and whether a
// file is staged. For bartleby retire: the branch, whether a release branch
// exists, and whether the last release has a tag. For bartleby add, init, and update: whether git could bring
// back a file that Bartleby is about to replace. For bartleby init: the origin
// remote's address. Bartleby only reads git. It never
// runs a command that changes anything, and prints those for you instead.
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
	/** True when the branch exists here or on origin. */
	hasBranch: (name: string) => Promise<boolean>;
	/** True when the file has staged changes. */
	isStaged: (file: string) => Promise<boolean>;
	/** True when the tag exists here. */
	hasTag: (name: string) => Promise<boolean>;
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
	const refExists = async (ref: string) =>
		(await git(root, ["rev-parse", "--verify", "--quiet", ref])).ok;
	return {
		branch: branch.stdout || undefined,
		hasUpstream: upstream.ok,
		hasBranch: async (name) =>
			(await refExists(`refs/heads/${name}`)) ||
			(await refExists(`refs/remotes/origin/${name}`)),
		// git diff --quiet exits with 1 when there are differences.
		isStaged: async (file) =>
			(await git(root, ["diff", "--cached", "--quiet", "--", file])).code === 1,
		hasTag: (name) => refExists(`refs/tags/${name}`),
	};
}

/** The address of the origin remote, or undefined if there is none. */
export async function originUrl(root: string): Promise<string | undefined> {
	const url = await git(root, ["remote", "get-url", "origin"]);
	return url.ok && url.stdout ? url.stdout : undefined;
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
