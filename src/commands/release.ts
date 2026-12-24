// bartleby release: sets a new version in the project's version files. A
// release candidate also gets release notes, and a release also moves what's
// under Unreleased in the changelog under its version. Bartleby prints the git
// commands, including the ones for the release branch, and never runs them.
import path from "node:path";
import {
	CHANGELOG_FILE,
	type Changelog,
	latestRelease,
	moveUnreleased,
	readChangelog,
	unreleased,
} from "../changelog.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { type GitState, readGit } from "../git.js";
import {
	BARTLEBY_FOLDER,
	DRAFTS_FOLDER,
	planBartlebyIgnore,
} from "../gitignore.js";
import { localDate } from "../inputs.js";
import { errors, problems, questions, report } from "../messages.js";
import {
	isInside,
	type Outcome,
	Plan,
	runPlan,
	type WriteOptions,
} from "../plan.js";
import {
	projectRegistries,
	REGISTRY_LABELS,
	type Registry,
	savedRegistries,
} from "../registries.js";
import {
	compareVersions,
	formatPypiVersion,
	formatVersion,
	nextVersions,
	parseVersion,
	releaseBranch,
	type Version,
} from "../semver.js";
import { shellQuote } from "../shell.js";
import { render } from "../templates.js";
import { readVersionFiles, type VersionFiles, writtenIn } from "../versions.js";
import { type Publisher, publishers } from "../workflows.js";

const OTHER = "other";

/**
 * The first dev version of `version`'s minor, such as 0.2.0-dev.0 for 0.2.0,
 * when going from `current` to `version` can only be done on main while main
 * holds a release version, such as in a project that started using Bartleby
 * after a release. A release branch holds one minor version, so it never goes
 * from a release to another minor version's candidate or release. Only used
 * outside a git repository: in one, Bartleby reads the branch instead.
 */
function devVersionFirst(
	current: Version,
	version: Version,
): Version | undefined {
	if (current.stage !== "release" || version.stage === "dev") return undefined;
	if (version.major === current.major && version.minor === current.minor)
		return undefined;
	return { ...version, patch: 0, stage: "dev", number: 0 };
}

/**
 * A version from the argument, which must come after `current`. Without git,
 * `checkMain` also turns away a version that needs main to hold a dev version.
 */
function versionArgument(
	value: string,
	current: Version,
	checkMain: boolean,
): Version {
	const version = parseVersion(value);
	if (!version) throw errors.invalidVersion(value.trim());
	if (compareVersions(version, current) <= 0) {
		// A release to suggest, not the dev version that comes first after one.
		const suggestion = nextVersions(current).find(({ kind }) => kind !== "dev");
		throw errors.versionNotNewer(
			formatVersion(version),
			formatVersion(current),
			formatVersion(suggestion?.version ?? current),
		);
	}
	const dev = checkMain && devVersionFirst(current, version);
	if (dev)
		throw errors.mainHoldsRelease(
			formatVersion(version),
			formatVersion(current),
			formatVersion(dev),
		);
	return version;
}

/** Asks which version comes next, offering the likely ones and a version you type. */
async function askVersion(
	current: Version,
	checkMain: boolean,
	ctx: Context,
): Promise<Version> {
	const choices = nextVersions(current);
	const answer = await ctx.prompter.select<string>({
		message: questions.version,
		flag: "version",
		options: [
			...choices.map(({ kind, version }) => ({
				value: formatVersion(version),
				hint: questions.versionHints[kind],
			})),
			{
				value: OTHER,
				label: questions.otherVersion,
				hint: questions.otherVersionHint,
			},
		],
	});
	if (answer !== OTHER) return versionArgument(answer, current, checkMain);
	const typed = await ctx.prompter.text({
		message: questions.typedVersion,
		flag: "version",
		placeholder: questions.typedVersionHint,
		validate: (value) => {
			const version = parseVersion(value);
			if (!version) return problems.notVersion;
			if (compareVersions(version, current) <= 0)
				return problems.notNewer(formatVersion(current));
			const dev = checkMain && devVersionFirst(current, version);
			if (dev) return problems.mainHoldsRelease(formatVersion(dev));
			return undefined;
		},
	});
	return versionArgument(typed, current, checkMain);
}

/** The version from the argument, or else from a question. Outside a terminal, a missing one is an error. */
async function chooseVersion(
	argument: string | undefined,
	current: Version,
	checkMain: boolean,
	ctx: Context,
): Promise<Version> {
	if (argument !== undefined)
		return versionArgument(argument, current, checkMain);
	if (ctx.prompter.interactive) return askVersion(current, checkMain, ctx);
	throw errors.missingArgument(
		"version",
		"bartleby release 0.1.0",
		ctx.prompter.noInput,
	);
}

/**
 * The commands that install this version from each registry, such as
 * npm install -g @codesue/bartleby@0.1.0. A registry whose file has no
 * package name gets none.
 */
function installCommands(
	{ packageJson, pyproject }: VersionFiles,
	registries: Registry[],
	version: Version,
): string[] {
	const commands: string[] = [];
	if (registries.includes("npm") && typeof packageJson?.name === "string") {
		const global = packageJson.bin === undefined ? "" : " -g";
		const spec = `${packageJson.name}@${formatVersion(version)}`;
		commands.push(`npm install${global} ${shellQuote(spec)}`);
	}
	if (registries.includes("pypi") && typeof pyproject?.name === "string") {
		const spec = `${pyproject.name}==${formatPypiVersion(version)}`;
		commands.push(`pip install ${shellQuote(spec)}`);
	}
	return commands;
}

/**
 * The command that publishes to npm. npm publishes a scoped package, such as
 * @codesue/bartleby, as private unless told otherwise, so a scoped package
 * gets --access public, unless package.json's publishConfig sets the access.
 */
function npmPublishCommand({ packageJson }: VersionFiles): string {
	const name = packageJson?.name;
	const scoped = typeof name === "string" && name.startsWith("@");
	const access = (
		packageJson?.publishConfig as { access?: unknown } | undefined
	)?.access;
	if (!scoped || access !== undefined) return "npm publish";
	return "npm publish --access public";
}

/** The commands that publish the release to each registry. */
function publishCommands(
	versionFiles: VersionFiles,
	registries: Registry[],
): string[] {
	const commands: string[] = [];
	if (registries.includes("npm"))
		commands.push(npmPublishCommand(versionFiles));
	if (registries.includes("pypi"))
		commands.push("python -m build && python -m twine upload dist/*");
	return commands;
}

/** The first workflow, by file name, that publishes to each registry. */
async function ciPublishers(
	root: string,
): Promise<Partial<Record<Registry, Publisher>>> {
	const found: Partial<Record<Registry, Publisher>> = {};
	for (const publisher of await publishers(root))
		for (const registry of publisher.registries)
			if (!found[registry]) found[registry] = publisher;
	return found;
}

/**
 * What to do after pushing the tag for a registry a workflow publishes to,
 * with the commands that publish by hand in case a release is ever cut
 * without it.
 */
function ciPublishLines(
	registry: Registry,
	{ workflow, stagesNpm }: Publisher,
	versionFiles: VersionFiles,
): string {
	const label = REGISTRY_LABELS[registry].label;
	if (registry === "npm" && stagesNpm) {
		const name = versionFiles.packageJson?.name;
		const list =
			typeof name === "string"
				? `npm stage list ${shellQuote(name)}`
				: "npm stage list";
		return report.ciStages(
			workflow,
			[list, "npm stage approve STAGE_ID"],
			["npm stage publish"],
		);
	}
	return report.ciPublishes(
		workflow,
		label,
		publishCommands(versionFiles, [registry]),
	);
}

// Releases are cut from a release branch, one for each minor version, such as
// release/0.1. Changes land on main first and are cherry-picked onto it, so
// main holds a dev version and a release branch never does. Bartleby reads
// the branch from git. Outside a git repository, it goes by the versions.

/** How the printed git commands start and push. */
interface BranchSteps {
	/** True when on main, going to a candidate or a release, which starts the release branch. */
	startsBranch: boolean;
	/** True when the push needs -u origin, for a branch with no upstream yet. */
	setsUpstream: boolean;
	/** On main after a release, the release whose changelog section main took. */
	brought?: string;
}

/**
 * Where `version` goes: main for a dev version or a minor version's first
 * candidate or release, and its release branch once that exists. A patch
 * with no release branch goes on one started from the last patch's tag.
 */
async function branchFor(
	git: GitState,
	version: Version,
): Promise<{ branch: string; from?: string }> {
	if (version.stage === "dev") return { branch: "main" };
	const branch = releaseBranch(version);
	if (await git.hasBranch(branch)) return { branch };
	if (version.patch === 0) return { branch: "main" };
	const last: Version = {
		...version,
		patch: version.patch - 1,
		stage: "release",
		number: 0,
	};
	return { branch, from: `v${formatVersion(last)}` };
}

/**
 * The branch steps, read from git. Stops, before anything is written, when
 * `version` doesn't go on the current branch.
 */
async function gitSteps(
	git: GitState,
	current: Version,
	version: Version,
	changelog: Changelog | undefined,
): Promise<BranchSteps> {
	const { branch, from } = await branchFor(git, version);
	if (from || git.branch !== branch)
		throw errors.wrongBranch(formatVersion(version), git.branch, branch, from);
	const startsBranch = branch === "main" && version.stage !== "dev";
	const steps: BranchSteps = {
		startsBranch,
		setsUpstream: startsBranch || !git.hasUpstream,
	};
	// Main took the release commit without committing it, so CHANGELOG.md is
	// staged and its newest release comes after main's version.
	if (version.stage !== "dev" || !changelog) return steps;
	if (!(await git.isStaged(CHANGELOG_FILE))) return steps;
	const latest = latestRelease(changelog);
	const latestVersion = latest && parseVersion(latest);
	if (latestVersion && compareVersions(latestVersion, current) > 0)
		steps.brought = latest;
	return steps;
}

/** The branch steps without git: going from a dev version to a candidate or release means main starts the branch. */
function versionSteps(current: Version, version: Version): BranchSteps {
	const startsBranch = current.stage === "dev" && version.stage !== "dev";
	return { startsBranch, setsUpstream: startsBranch };
}

/**
 * The commands that bring a release's changelog section into main, keeping
 * main's version files. After a minor or major release, main then moves to
 * the next minor's dev version. After a patch, it keeps its dev version.
 */
function bringIntoMain(version: Version, versionFiles: string[]): string[] {
	const formatted = formatVersion(version);
	const commands = [
		"git switch main",
		`git cherry-pick --no-commit v${formatted}`,
	];
	if (versionFiles.length > 0)
		commands.push(
			`git restore --source=HEAD --staged --worktree ${versionFiles.join(" ")}`,
		);
	if (version.patch === 0) {
		const nextDev: Version = {
			major: version.major,
			minor: version.minor + 1,
			patch: 0,
			stage: "dev",
			number: 0,
		};
		commands.push(`bartleby release ${formatVersion(nextDev)}`);
		return commands;
	}
	commands.push(
		`git add ${CHANGELOG_FILE}`,
		`git commit -m "chore: add ${formatted} to the changelog"`,
		"git push",
	);
	return commands;
}

/**
 * Plans bartleby.toml: the version if it holds one, and the registries if
 * they aren't saved yet. Plans nothing when it needs neither.
 */
function planSettings(
	plan: Plan,
	config: ProjectConfig,
	{ files }: VersionFiles,
	version: Version,
	registries: Registry[],
): void {
	const settings: Settings = {};
	if (savedRegistries(config) === undefined) settings.registries = registries;
	const holdsVersion = files.some(({ file }) => file === CONFIG_FILE);
	if (holdsVersion) settings.version = formatVersion(version);
	const { contents, changed } = updateConfig(config, settings);
	const target = path.join(plan.cwd, CONFIG_FILE);
	if (holdsVersion)
		plan.edit(
			target,
			contents,
			report.setsVersion(formatVersion(version), settings.registries),
		);
	else if (settings.registries) plan.update(target, contents, changed);
}

/** The release that `version` is or leads to, such as 0.2.0 for 0.2.0-rc.1. */
function finalVersion(version: Version): Version {
	return { ...version, stage: "release", number: 0 };
}

/**
 * Plans release notes from what's under Unreleased, and for a release, moves
 * that under the new version in CHANGELOG.md. Returns where the notes go.
 */
async function planNotes(
	plan: Plan,
	changelog: Changelog | undefined,
	version: Version,
	installs: string[],
	ctx: Context,
): Promise<string> {
	if (!changelog) throw errors.noChangelogToRelease(CHANGELOG_FILE);
	const formatted = formatVersion(version);
	const isRelease = version.stage === "release";
	if (isRelease)
		plan.edit(
			path.join(plan.cwd, CHANGELOG_FILE),
			moveUnreleased(changelog, formatted, localDate(ctx.now)),
			report.movesUnreleased(formatted),
		);
	const candidate = {
		version: formatted,
		release: formatVersion(finalVersion(version)),
	};
	const notes = path.join(
		plan.cwd,
		DRAFTS_FOLDER,
		formatted,
		"release-notes.md",
	);
	plan.write(
		notes,
		await render("release/release-notes.md.njk", {
			changes: unreleased(changelog),
			installs: isRelease ? installs : [],
			candidate: isRelease ? null : candidate,
		}),
	);
	await planBartlebyIgnore(plan, plan.cwd);
	return notes;
}

/** The files to commit: everything Bartleby changed, except what's in .bartleby/, which git ignores. */
function filesToCommit(outcomes: Outcome[], root: string): string[] {
	const ignored = path.join(root, BARTLEBY_FOLDER);
	return outcomes
		.filter(({ status }) => status !== "unchanged")
		.filter(({ status }) => !status.startsWith("skip"))
		.filter(({ file }) => !isInside(ignored, file.path))
		.map(({ display }) => display);
}

function commitMessage(version: Version, brought: string | undefined): string {
	const formatted = formatVersion(version);
	if (brought)
		return `chore: add ${brought} to the changelog and set version to ${formatted}`;
	if (version.stage === "dev") return `chore: set version to ${formatted}`;
	return `chore: release ${formatted}`;
}

/** What the printed next steps depend on. */
interface Released {
	version: Version;
	versionFiles: VersionFiles;
	registries: Registry[];
	steps: BranchSteps;
	/** The files to commit, relative to the project's folder. */
	files: string[];
	/** The release notes, relative to the project's folder. A dev version has none. */
	notes?: string;
}

/**
 * The commands that commit the version and push it. A release is also
 * tagged. A dev version is pushed only when it brings a release into main.
 */
function gitCommands({ version, steps, files }: Released): string[] {
	const { startsBranch, setsUpstream, brought } = steps;
	const branch = version.stage === "dev" ? "main" : releaseBranch(version);
	const message = commitMessage(version, brought);
	const added = files.map(shellQuote);
	if (brought) added.push(CHANGELOG_FILE);

	const commands: string[] = [];
	if (startsBranch) commands.push(`git switch -c ${branch}`);
	commands.push(`git add ${added.join(" ")}`, `git commit -m "${message}"`);
	if (version.stage === "dev" && !brought) return commands;

	let push = "git push";
	if (setsUpstream) push += " -u";
	if (version.stage === "release") {
		commands.push(`git tag -a v${formatVersion(version)} -m "${message}"`);
		push += " --follow-tags";
	}
	if (setsUpstream) push += ` origin ${branch}`;
	commands.push(push);
	return commands;
}

/**
 * What to do after Bartleby writes the files. A release is also published:
 * by its workflow, for a registry that has one in `workflows`, or by hand.
 */
function nextSteps(
	released: Released,
	workflows: Partial<Record<Registry, Publisher>>,
): string[] {
	const { version, versionFiles, registries, notes } = released;
	const commands = gitCommands(released);
	if (version.stage !== "release") return [report.releaseNext(notes, commands)];
	if (!notes) throw new Error("A release always has release notes.");

	const byHand = registries.filter((registry) => !workflows[registry]);
	commands.push(...publishCommands(versionFiles, byHand));
	// The GitHub release comes last, because its notes say how to install the
	// version. When a workflow publishes, it waits for that.
	const createRelease = `gh release create v${formatVersion(version)} --notes-file ${shellQuote(notes)}`;
	const waits = byHand.length < registries.length;
	if (!waits) commands.push(createRelease);

	const lines = [report.releaseNext(notes, commands)];
	for (const registry of registries) {
		const workflow = workflows[registry];
		if (workflow) lines.push(ciPublishLines(registry, workflow, versionFiles));
	}
	if (waits) lines.push(report.githubRelease(createRelease));
	const restored = versionFiles.files.map(({ file }) => shellQuote(file));
	lines.push(report.bringIntoMain(bringIntoMain(version, restored)));
	return lines;
}

/**
 * Sets the version in the version files. For a release candidate it also
 * drafts release notes from what's under Unreleased, and for a release it
 * moves that under the new version in CHANGELOG.md. Then it prints the
 * commands that commit, push, and publish the version.
 */
export async function release(
	versionArg: string | undefined,
	options: WriteOptions,
	ctx: Context,
) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const retired = textSetting(config, "retired_on");
	if (retired !== undefined) throw errors.releaseRetired(CONFIG_FILE, retired);
	const versionFiles = await readVersionFiles(root, config);
	const { files, current, versionFromTag } = versionFiles;
	const git = await readGit(root);
	const version = await chooseVersion(versionArg, current, !git, ctx);
	const registries = await projectRegistries(config, root);

	const plan = new Plan(root);
	for (const { file, contents } of files) {
		// bartleby.toml can hold the version too, and planSettings plans it.
		if (file === CONFIG_FILE) continue;
		plan.edit(
			path.join(root, file),
			contents(version),
			report.setsVersion(writtenIn(file, version)),
		);
	}
	planSettings(plan, config, versionFiles, version, registries);

	const changelog = await readChangelog(root);
	const steps = git
		? await gitSteps(git, current, version, changelog)
		: versionSteps(current, version);
	let notes: string | undefined;
	if (version.stage !== "dev") {
		const installs = installCommands(versionFiles, registries, version);
		notes = await planNotes(plan, changelog, version, installs, ctx);
	}
	// Read before anything is written, so a workflow it can't read stops it.
	const workflows = version.stage === "release" ? await ciPublishers(root) : {};

	const outcomes = await runPlan(plan, options, ctx);
	if (versionFromTag) {
		const messages = options.dryRun ? report.dryRun : report.done;
		const tag = `v${formatVersion(version)}`;
		ctx.stdout.write(`${messages.versionFromTag(tag)}\n`);
	}
	if (options.dryRun) return;
	const released: Released = {
		version,
		versionFiles,
		registries,
		steps,
		files: filesToCommit(outcomes, root),
		notes: notes && plan.display(notes),
	};
	for (const line of nextSteps(released, workflows))
		ctx.stdout.write(`${line}\n`);
}
