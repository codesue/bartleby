// What a project already has from Bartleby, for the commands that compare it
// with the running version: update, which changes it, and check, which reports.
import path from "node:path";
import { CHANGELOG_FILE } from "../changelog.js";
import { type ProjectConfig, textSetting } from "../config.js";
import { exists, readIfExists } from "../files.js";
import { projectLicense } from "../license.js";
import { errors } from "../messages.js";
import { packageVersion } from "../paths.js";
import { Plan } from "../plan.js";
import type { Registry } from "../registries.js";
import { areCompatible, parseVersion, type Version } from "../semver.js";
import {
	bartlebyVersion,
	keepActionVersions,
	PAGES_WORKFLOW,
	PUBLISH_WORKFLOW,
} from "../workflows.js";
import { changelogName } from "./add/changelog.js";
import { planStyles } from "./add/styles.js";
import { planChangelog, planGithub, RELEASING_FILE } from "./project-files.js";

/**
 * Where add styles writes when bartleby.toml doesn't say: public/, styles/, or
 * the top-level directory, which 0.2.0 used.
 */
const STYLES_DIRECTORIES = ["public", "styles", "."];

/** The files whose text depends on the project's registries. */
const REGISTRY_FILES = [
	RELEASING_FILE,
	".github/dependabot.yml",
	PUBLISH_WORKFLOW,
];

/** True if the project has a file whose text depends on its registries. */
export async function usesRegistries(root: string): Promise<boolean> {
	for (const file of REGISTRY_FILES)
		if (await exists(path.join(root, file))) return true;
	return false;
}

/** Each directory the project's styles may be in, as an absolute path. */
function stylesDirectories(root: string, config: ProjectConfig): Set<string> {
	const directories = [...STYLES_DIRECTORIES];
	const saved = textSetting(config, "styles_directory");
	if (saved !== undefined) directories.unshift(saved);
	return new Set(directories.map((directory) => path.resolve(root, directory)));
}

/**
 * Adds each file in `planned` that the project already has to `plan`. The
 * publish workflow keeps the versions of the actions it runs.
 */
async function keepExisting(plan: Plan, planned: Plan): Promise<void> {
	for (const { path: file, contents } of planned.files) {
		// The changelog is yours, so Bartleby never compares or replaces it here.
		if (path.basename(file) === CHANGELOG_FILE) continue;
		if (!(await exists(file))) continue;
		if (plan.display(file) === PUBLISH_WORKFLOW) {
			const existing = await readIfExists(file, PUBLISH_WORKFLOW);
			plan.write(file, keepActionVersions(String(contents), existing ?? ""));
			continue;
		}
		plan.write(file, contents);
	}
}

/**
 * Plans the running Bartleby's version of each file the project has from it,
 * for these registries. The Pages workflow isn't one of them, because update
 * changes only its range, and neither are favicons and the social preview,
 * because a project may have its own.
 */
export async function planExisting(
	root: string,
	config: ProjectConfig,
	registries: Registry[],
): Promise<Plan> {
	const plan = new Plan(root);
	const name = changelogName(config);
	const license = await projectLicense(config, root);
	await keepExisting(
		plan,
		await planChangelog(new Plan(root), root, name, registries),
	);
	await keepExisting(
		plan,
		await planGithub(new Plan(root), root, registries, license),
	);
	for (const directory of stylesDirectories(root, config))
		if (await exists(path.join(directory, "bartleby.css")))
			await keepExisting(plan, await planStyles(new Plan(root), directory));
	return plan;
}

/** What the Pages workflow runs, as in npx @codesue/bartleby@^0.2.0 build site. */
export interface Workflow {
	text: string;
	/** The version or range after the package's name, such as ^0.2.0. */
	runs: string;
	/** True when `runs` is a range such as ^0.2.0, as Bartleby writes it. */
	hasRange: boolean;
	/** True when that range is too old to include the running Bartleby. */
	isOlder: boolean;
}

/** Negative when `a` is of an earlier minor version than `b`, 0 when they share one. */
const compareMinors = (a: Version, b: Version) =>
	a.major - b.major || a.minor - b.minor;

/**
 * The project's Pages workflow, or undefined if it has none that runs a
 * version of Bartleby. A later version than the running one is an error,
 * which names `command` as the one to run again.
 */
export async function readWorkflow(
	root: string,
	command: "check" | "update" | "retire",
): Promise<Workflow | undefined> {
	const file = path.join(root, PAGES_WORKFLOW);
	const text = await readIfExists(file, PAGES_WORKFLOW);
	const runs = text && /@codesue\/bartleby@([^\s"']+)/.exec(text)?.[1];
	if (!runs) return undefined;
	const version = parseVersion(runs.replace(/^\^/, ""));
	if (!version) return { text, runs, hasRange: false, isOlder: false };
	const running = bartlebyVersion();
	const order = compareMinors(version, running);
	if (order > 0) throw errors.projectIsNewer(command, runs, packageVersion());
	const hasRange = runs.startsWith("^");
	const isOlder = hasRange && order < 0 && !areCompatible(version, running);
	return { text, runs, hasRange, isOlder };
}
