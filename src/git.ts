// Reads the project's git state for bartleby release: which branch it's on,
// whether that branch has an upstream, whether a branch exists, and whether a
// file is staged. Bartleby only reads git. It never runs a command that
// changes anything, and prints those for you instead.
import { execFile } from "node:child_process";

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
	};
}
