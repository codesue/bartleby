// A project's GitHub Actions workflows: the one that publishes its page, and
// the ones that publish its releases. Bartleby reads the release workflows so
// `release` can print which one starts when you push the tag, and so
// `add github`, `init`, `update`, and `check` can report when two of them
// publish to the same registry.
import { readdir } from "node:fs/promises";
import path from "node:path";
import { readIfExists } from "./files.js";
import { describeFsError, errors } from "./messages.js";
import { packageVersion } from "./paths.js";
import type { Registry } from "./registries.js";
import { caretRange, parseVersion, type Version } from "./semver.js";

const WORKFLOWS = ".github/workflows";

/** The workflow that publishes the project page, relative to the project's directory. */
export const PAGES_WORKFLOW = `${WORKFLOWS}/pages.yml`;

/** The workflow that `add github` writes, relative to the project's directory. */
export const PUBLISH_WORKFLOW = `${WORKFLOWS}/publish.yml`;

/** The lockfile that gh actions-lock writes, relative to the project's directory. */
export const ACTIONS_LOCKFILE = `${WORKFLOWS}/actions.lock`;

/** The running Bartleby's version, read into its parts. */
export function bartlebyVersion(): Version {
	const version = parseVersion(packageVersion());
	if (!version)
		throw new Error(
			`Bartleby's own version, ${packageVersion()}, isn't one it can read.`,
		);
	return version;
}

/** The range of versions the Pages workflow runs, such as ^0.3.0, for the running Bartleby. */
export function currentRange(): string {
	return caretRange(bartlebyVersion());
}

/** A workflow that publishes to at least one registry. */
export interface Publisher {
	/** The workflow, relative to the project's directory. */
	workflow: string;
	registries: Registry[];
	/** True when it stages npm releases for approval, with npm stage publish. */
	stagesNpm: boolean;
}

/** The commands that publish to npm. pnpm -r publishes every package in a workspace. */
const NPM_PUBLISH = /\b(npm|pnpm|yarn|bun) ((stage|-r) )?publish\b/;

/** The commands that publish to PyPI, and the PyPI publish action. */
const PYPI_PUBLISH =
	/pypi-publish|\btwine upload\b|\b(uv|poetry|hatch|flit|pdm) publish\b/;

/** The workflow files in .github/workflows, sorted, or none if there's no such directory. */
async function workflowFiles(root: string): Promise<string[]> {
	try {
		const names = await readdir(path.join(root, WORKFLOWS));
		return names.filter((name) => /\.ya?ml$/.test(name)).sort();
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		if (code === "ENOENT" || code === "ENOTDIR") return [];
		throw errors.cannotReadFile(WORKFLOWS, describeFsError(error, "read"));
	}
}

/** The lines of a workflow that do something: no comments and no dry runs. */
export function activeLines(text: string): string[] {
	return text
		.split("\n")
		.filter(
			(line) =>
				!line.trimStart().startsWith("#") && !line.includes("--dry-run"),
		);
}

/** A step that runs an action: what comes before its version, the action, and the version with any comment after it. */
const ACTION = /^(\s*(?:-\s+)?uses:\s+([^\s@#]+)@)(\S.*?)\s*$/;

/**
 * `workflow`, with each action at the version that `existing` has, such as v7
 * in actions/checkout@v7. Dependabot moves a project's actions to newer
 * versions, so a different version isn't an edit, or out of date. An action
 * that `existing` doesn't use keeps its version.
 */
export function keepActionVersions(workflow: string, existing: string): string {
	const versions = new Map<string, string>();
	for (const line of existing.split("\n")) {
		const [, , action, version] = ACTION.exec(line) ?? [];
		if (action && version) versions.set(action, version);
	}
	return workflow
		.split("\n")
		.map((line) => {
			const [, start, action] = ACTION.exec(line) ?? [];
			const version = action && versions.get(action);
			if (!version) return line;
			return `${start}${version}`;
		})
		.join("\n");
}

/** The actions that a lockfile lists for `workflow`, such as actions/checkout@v7.0.1. */
function lockedActions(lockfile: string, workflow: string): Set<string> {
	const lines = lockfile
		.split("\n")
		.map((line) => line.trim().replaceAll(/["']/g, ""));
	const locked = new Set<string>();
	const start = lines.indexOf(`${workflow}:`);
	if (start === -1) return locked;
	for (const line of lines.slice(start + 1)) {
		if (!line.startsWith("- ")) break;
		locked.add(line.slice(2));
	}
	return locked;
}

/** True when the lockfile lists any action for `workflow`. */
export function locksWorkflow(lockfile: string, workflow: string): boolean {
	return lockedActions(lockfile, workflow).size > 0;
}

/** True when the lockfile lists every action in `text`, the contents of `workflow`. */
export function locksActions(
	lockfile: string,
	workflow: string,
	text: string,
): boolean {
	const locked = lockedActions(lockfile, workflow);
	for (const line of text.split("\n")) {
		const [, , action, version] = ACTION.exec(line) ?? [];
		if (!action || !version) continue;
		// The version can have a comment after it.
		const [ref] = version.split(/\s/);
		if (!locked.has(`${action}@${ref}`)) return false;
	}
	return true;
}

/**
 * The workflows that publish to a registry, sorted by file name, read from
 * the lines that run a publish command, such as npm publish or uv publish, or
 * the PyPI publish action. Comments and dry runs don't count.
 */
export async function publishers(root: string): Promise<Publisher[]> {
	const found: Publisher[] = [];
	for (const name of await workflowFiles(root)) {
		const workflow = `${WORKFLOWS}/${name}`;
		const text = await readIfExists(path.join(root, workflow), workflow);
		const lines = activeLines(text ?? "");
		const npm = lines.find((line) => NPM_PUBLISH.test(line));
		const pypi = lines.some((line) => PYPI_PUBLISH.test(line));
		const registries: Registry[] = [];
		if (npm) registries.push("npm");
		if (pypi) registries.push("pypi");
		if (registries.length === 0) continue;
		const stagesNpm = npm?.includes("npm stage publish") ?? false;
		found.push({ workflow, registries, stagesNpm });
	}
	return found;
}

/**
 * The workflows other than publish.yml that publish to any of `registries`,
 * each with the registries it shares with them.
 */
export async function otherPublishers(
	root: string,
	registries: readonly Registry[],
): Promise<Publisher[]> {
	const others: Publisher[] = [];
	for (const publisher of await publishers(root)) {
		if (publisher.workflow === PUBLISH_WORKFLOW) continue;
		const shared = publisher.registries.filter((registry) =>
			registries.includes(registry),
		);
		if (shared.length > 0) others.push({ ...publisher, registries: shared });
	}
	return others;
}

/** The registries publish.yml publishes to, or none if there's no publish.yml. */
export async function publishWorkflowRegistries(
	root: string,
): Promise<Registry[]> {
	const found = await publishers(root);
	const own = found.find(({ workflow }) => workflow === PUBLISH_WORKFLOW);
	return own?.registries ?? [];
}

/** True if publish.yml runs npm ci, as Bartleby's does before it publishes to npm. */
export async function publishWorkflowRunsNpmCi(root: string): Promise<boolean> {
	const file = path.join(root, PUBLISH_WORKFLOW);
	const text = await readIfExists(file, PUBLISH_WORKFLOW);
	return activeLines(text ?? "").some((line) => /\bnpm ci\b/.test(line));
}
