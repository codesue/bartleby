// Bartleby keeps unsent drafts in dead-letter-office/. Git should ignore that
// folder, ideally in the global gitignore so every project is covered at once.
import { execFile } from "node:child_process";
import { readFile, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { describeFsError, errors } from "./messages.js";
import type { Plan } from "./plan.js";

export const DRAFTS_FOLDER = "dead-letter-office/";

/** Where `bartleby build site` writes the page. It's build output, so git ignores it. */
export const SITE_FOLDER = "_site/";

/** The global gitignore: where it is, what it holds, and the system it's on. */
export interface GlobalIgnore {
	/** Absolute path of the file git reads as the global gitignore. */
	file: string;
	/** The home folder, used to show the path with ~ or $HOME in a POSIX shell. */
	home: string;
	platform: NodeJS.Platform;
	/** Whether the file and its folder exist, and whether the file ends with a newline. */
	state: "noFolder" | "noFile" | "endsWithNewline" | "noFinalNewline";
	/** True when the file already ignores dead-letter-office/. */
	ignoresDrafts: boolean;
}

/** The lines that ignore `folder`, such as dead-letter-office/, /dead-letter-office and dead-letter-office/**. */
function folderPatterns(folder: string): Set<string> {
	const name = folder.replace(/\/$/, "");
	return new Set(
		["", "/", "**/"].flatMap((prefix) =>
			["", "/", "/*", "/**"].map((suffix) => `${prefix}${name}${suffix}`),
		),
	);
}

/** True when these gitignore lines ignore `folder`. A later "!" line undoes an earlier one. */
function ignoresFolder(text: string, folder: string): boolean {
	const patterns = folderPatterns(folder);
	let ignored = false;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (patterns.has(line)) ignored = true;
		else if (line.startsWith("!") && patterns.has(line.slice(1)))
			ignored = false;
	}
	return ignored;
}

/** True when these gitignore lines ignore dead-letter-office/. */
export function ignoresDrafts(text: string): boolean {
	return ignoresFolder(text, DRAFTS_FOLDER);
}

/**
 * Plans adding `folder` to the .gitignore in `root`, unless that .gitignore
 * already ignores it. Every other line is kept. Returns true when it plans the line.
 */
async function planIgnore(
	plan: Plan,
	root: string,
	folder: string,
): Promise<boolean> {
	const file = path.join(root, ".gitignore");
	let text = "";
	try {
		text = await readFile(file, "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "ENOENT")
			throw errors.cannotReadFile(
				plan.display(file),
				describeFsError(error, "read"),
			);
	}
	if (ignoresFolder(text, folder)) return false;
	const separator = text === "" || text.endsWith("\n") ? "" : "\n";
	plan.addLine(file, `${text}${separator}${folder}\n`, folder);
	return true;
}

/** Plans adding _site/ to the .gitignore in `root`, unless it already ignores it. */
export function planSiteIgnore(plan: Plan, root: string): Promise<boolean> {
	return planIgnore(plan, root, SITE_FOLDER);
}

/**
 * Plans adding dead-letter-office/ to the .gitignore in `root`, unless the
 * global gitignore or that .gitignore already ignores it. Every other line is
 * kept. Returns true when it plans the line.
 */
export async function planDraftsIgnore(
	plan: Plan,
	root: string,
	global: GlobalIgnore,
): Promise<boolean> {
	if (global.ignoresDrafts) return false;
	return planIgnore(plan, root, DRAFTS_FOLDER);
}

/** The path set by core.excludesFile in the global git config, or undefined. */
async function configuredFile(
	env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
	try {
		const { stdout } = await promisify(execFile)(
			"git",
			["config", "--global", "--type=path", "--get", "core.excludesFile"],
			{ env },
		);
		return stdout.trim() || undefined;
	} catch {
		// Not set (exit code 1), or git isn't installed.
		return undefined;
	}
}

/**
 * Finds the global gitignore the way git does: core.excludesFile if it's set,
 * else $XDG_CONFIG_HOME/git/ignore, else ~/.config/git/ignore.
 */
export async function findGlobalIgnore(
	env: NodeJS.ProcessEnv = process.env,
	platform: NodeJS.Platform = process.platform,
): Promise<GlobalIgnore> {
	const home = env.HOME || os.homedir();
	const configured = await configuredFile(env);
	const file = configured
		? path.resolve(home, configured)
		: path.join(
				env.XDG_CONFIG_HOME || path.join(home, ".config"),
				"git",
				"ignore",
			);

	let text: string | undefined;
	try {
		text = await readFile(file, "utf8");
	} catch {
		text = undefined;
	}
	let state: GlobalIgnore["state"];
	if (text === undefined) {
		const folder = await stat(path.dirname(file)).catch(() => undefined);
		state = folder?.isDirectory() ? "noFile" : "noFolder";
	} else {
		state =
			text === "" || text.endsWith("\n") ? "endsWithNewline" : "noFinalNewline";
	}
	return {
		file,
		home,
		platform,
		state,
		ignoresDrafts: text !== undefined && ignoresDrafts(text),
	};
}

const SAFE_POSIX = /^[\w./@%+=:,-]+$/;

/** A path as a POSIX shell reads it: with ~ under the home folder, quoted if needed. */
function posixPath(file: string, home: string): string {
	const relative = path.posix.relative(home, file);
	const underHome =
		relative !== "" &&
		!relative.startsWith("..") &&
		!path.posix.isAbsolute(relative);
	if (underHome)
		return SAFE_POSIX.test(relative)
			? `~/${relative}`
			: `"$HOME/${relative.replace(/["$`\\]/g, "\\$&")}"`;
	return SAFE_POSIX.test(file) ? file : `'${file.replace(/'/g, `'\\''`)}'`;
}

/**
 * A path as PowerShell reads it. Always absolute: PowerShell's $HOME is the
 * Windows profile folder, which isn't the folder git uses when HOME is set.
 */
function powerShellPath(file: string): string {
	return `'${path.win32.normalize(file).replace(/'/g, "''")}'`;
}

/** The command that adds dead-letter-office/ to the global gitignore, for the shell people use on this system. */
export function addDraftsCommand(global: GlobalIgnore): string {
	if (global.platform === "win32") {
		const file = powerShellPath(global.file);
		const folder = powerShellPath(path.win32.dirname(global.file));
		switch (global.state) {
			case "noFolder":
				return `New-Item -ItemType Directory -Force ${folder} | Out-Null; Add-Content ${file} '${DRAFTS_FOLDER}'`;
			case "noFinalNewline":
				return `Add-Content ${file} "\`n${DRAFTS_FOLDER}"`;
			default:
				return `Add-Content ${file} '${DRAFTS_FOLDER}'`;
		}
	}
	const file = posixPath(global.file, global.home);
	const folder = posixPath(path.posix.dirname(global.file), global.home);
	switch (global.state) {
		case "noFolder":
			return `mkdir -p ${folder} && echo '${DRAFTS_FOLDER}' >> ${file}`;
		case "noFinalNewline":
			return `printf '\\n${DRAFTS_FOLDER}\\n' >> ${file}`;
		default:
			return `echo '${DRAFTS_FOLDER}' >> ${file}`;
	}
}
