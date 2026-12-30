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
import { isWebFont, planStyles } from "./add/styles.js";
import { planChangelog, planGithub, RELEASING_FILE } from "./project-files.js";

/**
 * Where add styles writes when bartleby.toml has no directory: public/, styles/, or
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

/** Each directory with the project's styles in it, as an absolute path. */
export async function stylesDirectories(
	root: string,
	config: ProjectConfig,
): Promise<string[]> {
	const directories = [...STYLES_DIRECTORIES];
	const saved = textSetting(config, "styles_directory");
	if (saved !== undefined) directories.unshift(saved);
	const found = new Set<string>();
	for (const directory of directories) {
		const absolute = path.resolve(root, directory);
		if (await exists(path.join(absolute, "bartleby.css"))) found.add(absolute);
	}
	return [...found];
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
 * Adds the styles in `directory` that the project already has to `plan`. If
 * fonts.css is one of them, adds the fonts it uses too, even ones the project
 * doesn't have, because without them its pages would lose their fonts.
 */
async function keepExistingStyles(
	plan: Plan,
	directory: string,
): Promise<void> {
	const planned = await planStyles(new Plan(plan.cwd), directory);
	await keepExisting(plan, planned);
	const fontsCss = path.join(directory, "fonts.css");
	if (!(await exists(fontsCss))) return;
	for (const { path: file, contents } of planned.files)
		if (isWebFont(file) && !(await exists(file)))
			plan.writeFor(fontsCss, file, contents);
}

/**
 * Plans the running Bartleby's version of each file the project has from it,
 * for these registries. The Pages workflow isn't one of them, because update
 * changes only its range, and neither are favicons and the social preview,
 * because a project might have its own.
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
	for (const directory of await stylesDirectories(root, config))
		await keepExistingStyles(plan, directory);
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
