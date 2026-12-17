import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
	addDraftsCommand,
	findGlobalIgnore,
	type GlobalIgnore,
	ignoresDrafts,
} from "../src/gitignore.js";
import { tempDir } from "./helpers.js";

describe("ignoresDrafts", () => {
	it.each([
		["dead-letter-office/", true],
		["dead-letter-office", true],
		["/dead-letter-office/", true],
		["**/dead-letter-office/", true],
		["dead-letter-office/**", true],
		["  dead-letter-office/  ", true],
		["# dead-letter-office/", false],
		["dead-letter-office-old/", false],
		["dead-letter-office/\n!dead-letter-office/", false],
		["", false],
	])("%j is %s", (text, expected) => {
		expect(ignoresDrafts(text)).toBe(expected);
	});
});

const posix = (file: string, state: GlobalIgnore["state"]): GlobalIgnore => ({
	file,
	home: "/home/me",
	platform: "darwin",
	state,
	ignoresDrafts: false,
});

describe("addDraftsCommand", () => {
	it.each([
		[
			"noFolder",
			"mkdir -p ~/.config/git && echo 'dead-letter-office/' >> ~/.config/git/ignore",
		],
		["noFile", "echo 'dead-letter-office/' >> ~/.config/git/ignore"],
		["endsWithNewline", "echo 'dead-letter-office/' >> ~/.config/git/ignore"],
		[
			"noFinalNewline",
			"printf '\\ndead-letter-office/\\n' >> ~/.config/git/ignore",
		],
	] as const)("in a POSIX shell, when the state is %s", (state, command) => {
		expect(addDraftsCommand(posix("/home/me/.config/git/ignore", state))).toBe(
			command,
		);
	});

	it("quotes a path with spaces in it", () => {
		expect(
			addDraftsCommand(posix("/home/me/My Files/git ignore", "noFile")),
		).toBe(`echo 'dead-letter-office/' >> "$HOME/My Files/git ignore"`);
	});

	it("shows a path outside the home folder as it is", () => {
		expect(addDraftsCommand(posix("/etc/gitignore", "noFile"))).toBe(
			"echo 'dead-letter-office/' >> /etc/gitignore",
		);
		expect(addDraftsCommand(posix("/srv/it's/ignore", "noFile"))).toBe(
			`echo 'dead-letter-office/' >> '/srv/it'\\''s/ignore'`,
		);
	});

	const windows = (state: GlobalIgnore["state"]): GlobalIgnore => ({
		file: "C:\\Users\\me\\.config\\git\\ignore",
		home: "C:\\Users\\me",
		platform: "win32",
		state,
		ignoresDrafts: false,
	});

	it.each([
		[
			"noFolder",
			"New-Item -ItemType Directory -Force 'C:\\Users\\me\\.config\\git' | Out-Null; Add-Content 'C:\\Users\\me\\.config\\git\\ignore' 'dead-letter-office/'",
		],
		[
			"endsWithNewline",
			"Add-Content 'C:\\Users\\me\\.config\\git\\ignore' 'dead-letter-office/'",
		],
		[
			"noFinalNewline",
			"Add-Content 'C:\\Users\\me\\.config\\git\\ignore' \"`ndead-letter-office/\"",
		],
	] as const)("in PowerShell, when the state is %s", (state, command) => {
		expect(addDraftsCommand(windows(state))).toBe(command);
	});
});

/** Environment for git and the shell with a fresh home folder and global config. */
async function isolatedEnv(): Promise<NodeJS.ProcessEnv> {
	const home = await tempDir();
	const env: NodeJS.ProcessEnv = {
		...process.env,
		HOME: home,
		USERPROFILE: home,
		GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"),
		GIT_CONFIG_NOSYSTEM: "1",
	};
	delete env.XDG_CONFIG_HOME;
	return env;
}

const git = (args: string[], env: NodeJS.ProcessEnv, cwd?: string) =>
	execFileSync("git", args, { env, cwd, encoding: "utf8" });

/** Runs a command the way someone would paste it into their shell. */
function paste(command: string, env: NodeJS.ProcessEnv, platform: string) {
	if (platform === "win32")
		execFileSync("powershell", ["-NoProfile", "-Command", command], { env });
	else execFileSync("sh", ["-c", command], { env });
}

/** True when git, in a new repo, ignores a file in dead-letter-office/. */
async function gitIgnoresDrafts(env: NodeJS.ProcessEnv): Promise<boolean> {
	const repo = await tempDir();
	git(["init", "--quiet"], env, repo);
	try {
		git(["check-ignore", "--quiet", "dead-letter-office/draft.md"], env, repo);
		return true;
	} catch {
		return false;
	}
}

describe("findGlobalIgnore", () => {
	it("finds git's default file, even before it exists", async () => {
		const env = await isolatedEnv();
		const found = await findGlobalIgnore(env);
		expect(found).toMatchObject({
			file: path.join(env.HOME ?? "", ".config", "git", "ignore"),
			state: "noFolder",
			ignoresDrafts: false,
		});
	});

	it("follows core.excludesFile", async () => {
		const env = await isolatedEnv();
		const file = path.join(env.HOME ?? "", "dotfiles", "gitignore");
		await mkdir(path.dirname(file));
		await writeFile(file, "dead-letter-office/\n");
		git(["config", "--global", "core.excludesFile", file], env);
		expect(await findGlobalIgnore(env)).toMatchObject({
			file,
			state: "endsWithNewline",
			ignoresDrafts: true,
		});
	});

	const states = [
		["noFolder", undefined],
		["noFile", null],
		["endsWithNewline", "*.log\n"],
		["noFinalNewline", "*.log"],
	] as const;

	/** Sets up the global gitignore in `state`, pastes the printed command, and checks that git then ignores the folder. */
	async function check(
		platform: NodeJS.Platform,
		state: GlobalIgnore["state"],
		contents: string | null | undefined,
	) {
		const env = await isolatedEnv();
		const folder = path.join(env.HOME ?? "", ".config", "git");
		if (contents !== undefined) await mkdir(folder, { recursive: true });
		if (typeof contents === "string")
			await writeFile(path.join(folder, "ignore"), contents);

		const before = await findGlobalIgnore(env, platform);
		expect(before.state).toBe(state);
		expect(await gitIgnoresDrafts(env)).toBe(false);

		paste(addDraftsCommand(before), env, platform);

		expect(await gitIgnoresDrafts(env)).toBe(true);
		expect((await findGlobalIgnore(env, platform)).ignoresDrafts).toBe(true);
		if (contents) expect(await gitIgnoresLog(env)).toBe(true);
	}

	it.skipIf(process.platform === "win32").each(states)(
		"gives a shell command that makes git ignore dead-letter-office/ (%s)",
		(state, contents) => check(process.platform, state, contents),
	);

	it.runIf(process.platform === "win32").each(states)(
		"gives a PowerShell command that makes git ignore dead-letter-office/ (%s)",
		(state, contents) => check("win32", state, contents),
	);
});

/** True when the earlier *.log line still works after the new line was added. */
async function gitIgnoresLog(env: NodeJS.ProcessEnv): Promise<boolean> {
	const repo = await tempDir();
	git(["init", "--quiet"], env, repo);
	try {
		git(["check-ignore", "--quiet", "debug.log"], env, repo);
		return true;
	} catch {
		return false;
	}
}
