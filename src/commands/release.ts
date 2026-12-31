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
	booleanSetting,
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	type Settings,
	textSetting,
	updateConfig,
} from "../config.js";
import type { Context } from "../context.js";
import { type FullLinks, warnLinks, withFullLinks } from "../full-links.js";
import { type GitState, readGit } from "../git.js";
import { DRAFTS_DIRECTORY } from "../gitignore.js";
import { localDate } from "../inputs.js";
import {
	answerProblems,
	errors,
	questions,
	report,
	suggestions,
} from "../messages.js";
import { editedFiles, Plan, runPlan, type WriteOptions } from "../plan.js";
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
import { planSteps, printSteps, type Step } from "../steps.js";
import { render } from "../templates.js";
import {
	type DynamicVersion,
	readVersionFiles,
	type VersionFiles,
	writtenIn,
} from "../versions.js";
import { type Publisher, publishers } from "../workflows.js";

const OTHER = "other";

export interface ReleaseOptions extends WriteOptions {
	installGlobally?: boolean;
}

/**
 * The first dev version of `version`'s minor, such as 0.2.0-dev.0 for 0.2.0,
 * if main has to move to it before `version`. That happens when main holds a
 * release version, such as in a project that started using Bartleby after a
 * release. A release branch holds one minor version, so only main goes from a
 * release to another minor version. Bartleby uses this only outside a git
 * repository. In one, it reads the branch instead.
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
 * `checkMain` also rejects a version that needs main to hold a dev version.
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
			if (!version) return answerProblems.notVersion;
			if (compareVersions(version, current) <= 0)
				return answerProblems.notNewer(formatVersion(current));
			const dev = checkMain && devVersionFirst(current, version);
			if (dev) return answerProblems.mainHoldsRelease(formatVersion(dev));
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
		[],
		suggestions.versions(nextVersions(current)),
	);
}

/**
 * The name of the project's npm package, if it has a command. npm installs a
 * package's commands from `bin` or `directories.bin` in package.json.
 */
function packageWithCommand(
	{ packageJson }: VersionFiles,
	registries: Registry[],
): string | undefined {
	if (!registries.includes("npm")) return undefined;
	if (typeof packageJson?.name !== "string") return undefined;
	const directories = packageJson.directories as { bin?: unknown } | undefined;
	if (packageJson.bin === undefined && directories?.bin === undefined)
		return undefined;
	return packageJson.name;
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
	installGlobally: boolean | undefined,
): string[] {
	const commands: string[] = [];
	if (registries.includes("npm") && typeof packageJson?.name === "string") {
		const global = installGlobally ? " -g" : "";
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
 * @codesue/bartleby, as private by default, so a scoped package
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
 * without it. A package's first version on npm is always published by hand.
 * When this might be it, `mayBeFirst`, the steps cover that too.
 */
function ciPublishSteps(
	registry: Registry,
	{ workflow, stagesNpm }: Publisher,
	versionFiles: VersionFiles,
	mayBeFirst: boolean,
): Step[] {
	const label = REGISTRY_LABELS[registry].label;
	if (registry === "npm" && stagesNpm) {
		const name = versionFiles.packageJson?.name;
		const list =
			typeof name === "string"
				? `npm stage list ${shellQuote(name)}`
				: "npm stage list";
		const approve = [list, "npm stage approve STAGE_ID"];
		if (mayBeFirst)
			return report.ciFirstVersion(
				workflow,
				[npmPublishCommand(versionFiles)],
				approve,
			);
		return [report.ciStages(workflow, approve, ["npm stage publish"])];
	}
	const byHand = publishCommands(versionFiles, [registry]);
	return [report.ciPublishes(workflow, label, byHand)];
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
 * candidate or release, and its release branch after that, which might not
 * exist yet for a patch.
 */
async function branchFor(
	git: GitState,
	version: Version,
): Promise<{ branch: string; exists: boolean }> {
	if (version.stage === "dev") return { branch: "main", exists: true };
	const branch = releaseBranch(version);
	if (await git.hasBranch(branch)) return { branch, exists: true };
	if (version.patch === 0) return { branch: "main", exists: true };
	return { branch, exists: false };
}

/**
 * The tag of the last release before the patch `version`, such as v0.3.0
 * before 0.3.1, if there is one. When `current` is that release and has no
 * tag, an older tag won't do, because it would leave out fixes.
 */
async function lastTag(
	git: GitState,
	current: Version,
	version: Version,
): Promise<string | undefined> {
	const isSameMinor = releaseBranch(current) === releaseBranch(version);
	const oldest = isSameMinor && current.stage === "release" ? current.patch : 0;
	for (let patch = version.patch - 1; patch >= oldest; patch--) {
		const tag = `v${formatVersion(finalVersion({ ...version, patch }))}`;
		if (await git.hasTag(tag)) return tag;
	}
	return undefined;
}

/** True when git has a tag for a release other than `version`. */
async function hasOtherRelease(
	git: GitState,
	version: Version,
): Promise<boolean> {
	const tagged = (await git.tags()).map(parseVersion);
	return tagged.some(
		(other) =>
			other?.stage === "release" && compareVersions(other, version) !== 0,
	);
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
	const { branch, exists } = await branchFor(git, version);
	const formatted = formatVersion(version);
	if (!exists)
		throw errors.noReleaseBranch(
			formatted,
			git.branch,
			branch,
			`${version.major}.${version.minor}`,
			await lastTag(git, current, version),
		);
	if (git.branch !== branch)
		throw errors.wrongBranch(formatted, git.branch, branch);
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
 * When bartleby.toml is one of the version files, main also keeps its own
 * settings, so `installGlobally` saves that one there again.
 */
function bringIntoMain(
	version: Version,
	versionFiles: string[],
	installGlobally: boolean | undefined,
): string[] {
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
		let release = `bartleby release ${formatVersion(nextDev)}`;
		if (installGlobally && versionFiles.includes(CONFIG_FILE))
			release += " --install-globally";
		commands.push(release);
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
 * Plans bartleby.toml: the version if it holds one, the registries if they
 * aren't saved yet, and `installGlobally` if it isn't what's saved. Plans
 * nothing when it needs none of them.
 */
function planSettings(
	plan: Plan,
	config: ProjectConfig,
	{ files }: VersionFiles,
	version: Version,
	registries: Registry[],
	installGlobally: boolean | undefined,
): void {
	const settings: Settings = {};
	if (savedRegistries(config) === undefined) settings.registries = registries;
	settings.install_globally = installGlobally;
	const { contents, changed } = updateConfig(config, settings);
	const target = path.join(plan.cwd, CONFIG_FILE);
	if (files.some(({ file }) => file === CONFIG_FILE)) {
		const formatted = formatVersion(version);
		plan.edit(
			target,
			updateConfig(config, { ...settings, version: formatted }).contents,
			report.setsVersion(formatted, changed),
		);
		return;
	}
	if (changed.length > 0) plan.update(target, contents, changed);
}

/** The release that `version` is or leads to, such as 0.2.0 for 0.2.0-rc.1. */
function finalVersion(version: Version): Version {
	return { ...version, stage: "release", number: 0 };
}

/** The release notes that planNotes plans. */
interface Notes {
	/** Where they go, as an absolute path. */
	file: string;
	links: FullLinks;
}

/**
 * Plans release notes from what's under Unreleased, and for a release, moves
 * that under the new version in CHANGELOG.md. The notes link to files on GitHub
 * at the release's tag. A candidate has no tag, so its notes link to the release
 * branch.
 */
async function planNotes(
	plan: Plan,
	changelog: Changelog | undefined,
	version: Version,
	installs: string[],
	repository: string,
	ctx: Context,
): Promise<Notes> {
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
	const links = await withFullLinks(
		unreleased(changelog),
		plan.cwd,
		repository,
		isRelease ? `v${formatted}` : releaseBranch(version),
	);
	const file = path.join(
		plan.cwd,
		DRAFTS_DIRECTORY,
		formatted,
		"release-notes.md",
	);
	plan.write(
		file,
		await render("release/release-notes.md.njk", {
			changes: links.text,
			installs: isRelease ? installs : [],
			candidate: isRelease ? null : candidate,
		}),
	);
	return { file, links };
}

function commitMessage(version: Version, brought: string | undefined): string {
	const formatted = formatVersion(version);
	if (brought)
		return `chore: add ${brought} to the changelog and set version to ${formatted}`;
	if (version.stage === "dev") return `chore: set version to ${formatted}`;
	return `chore: release ${formatted}`;
}

/** What the next steps depend on. */
interface Released {
	version: Version;
	versionFiles: VersionFiles;
	registries: Registry[];
	steps: BranchSteps;
	/** The files to commit, relative to the project's directory. */
	files: string[];
	/** The release notes, relative to the project's directory. A dev version has none. */
	notes?: string;
	/** True when git has no tag for an earlier release, so the package might not be on npm yet. */
	mayBeFirst: boolean;
	/** The install_globally setting, or undefined for a package with no command. */
	installGlobally: boolean | undefined;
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
): Step[] {
	const {
		version,
		versionFiles,
		registries,
		notes,
		mayBeFirst,
		installGlobally,
	} = released;
	const commands = gitCommands(released);
	if (version.stage !== "release") return [report.releaseNext(notes, commands)];
	if (!notes) throw new Error("A release always has release notes.");

	const byHand = registries.filter((registry) => !workflows[registry]);
	commands.push(...publishCommands(versionFiles, byHand));
	// The GitHub release comes last, because its notes have the command that
	// installs the version. When a workflow publishes, it waits for that.
	const createRelease = `gh release create v${formatVersion(version)} --notes-file ${shellQuote(notes)}`;
	const waits = byHand.length < registries.length;
	if (!waits) commands.push(createRelease);

	const steps = [report.releaseNext(notes, commands)];
	for (const registry of registries) {
		const workflow = workflows[registry];
		if (workflow)
			steps.push(
				...ciPublishSteps(registry, workflow, versionFiles, mayBeFirst),
			);
	}
	if (waits) steps.push(report.githubRelease(createRelease));
	const restored = versionFiles.files.map(({ file }) => shellQuote(file));
	const commandsOnMain = bringIntoMain(version, restored, installGlobally);
	steps.push(...report.bringIntoMain(commandsOnMain, restored));
	const stagesNpm = registries.includes("npm") && workflows.npm?.stagesNpm;
	if (stagesNpm && mayBeFirst) steps.push(report.trustNext);
	return steps;
}

/** How to install an npm package with a command, for the release notes. */
interface Install {
	/** True to install it globally. Undefined for a package with no command, or when nothing sets it and the version has no notes. */
	globally: boolean | undefined;
	/** The package's name, when nothing sets how to install it and a release's notes need that. */
	assumedFor?: string;
}

/** How to install `packageName`, from --install-globally or bartleby.toml. */
function chooseInstall(
	packageName: string | undefined,
	options: ReleaseOptions,
	config: ProjectConfig,
	version: Version,
): Install {
	if (packageName === undefined) return { globally: undefined };
	const globally =
		options.installGlobally || booleanSetting(config, "install_globally");
	// Only a release's notes have the install command, so nothing else needs this.
	if (globally === undefined && version.stage === "release")
		return { globally: false, assumedFor: packageName };
	return { globally };
}

/** Plans the new version in each version file except bartleby.toml, which planSettings plans. */
function planVersion(
	plan: Plan,
	{ files }: VersionFiles,
	version: Version,
): void {
	for (const { file, contents } of files) {
		if (file === CONFIG_FILE) continue;
		plan.edit(
			path.join(plan.cwd, file),
			contents(version),
			report.setsVersion(writtenIn(file, version)),
		);
	}
}

/** Reports when pyproject.toml gets its version from somewhere else, and when the release notes assume npm install. */
function reportAssumptions(
	version: Version,
	dynamicVersion: DynamicVersion | undefined,
	assumedFor: string | undefined,
	dryRun: boolean,
	ctx: Context,
): void {
	const messages = dryRun ? report.dryRun : report.done;
	if (dynamicVersion?.source !== undefined) {
		const written = formatPypiVersion(version);
		ctx.stdout.write(
			`${messages.versionFromFile(dynamicVersion.source, written)}\n`,
		);
	} else if (dynamicVersion) {
		const tag = `v${formatVersion(version)}`;
		ctx.stdout.write(`${messages.versionFromTag(tag)}\n`);
	}
	if (assumedFor !== undefined)
		ctx.stdout.write(`\n${messages.assumesNotGlobal(assumedFor)}\n`);
}

/**
 * Sets the version in the version files. For a release candidate it also
 * drafts release notes from what's under Unreleased, and for a release it
 * moves that under the new version in CHANGELOG.md. Then it prints the
 * steps that commit, push, and publish the version, and saves them beside the
 * release notes. A dev version has no notes, and its steps are only printed.
 *
 * When neither --install-globally nor bartleby.toml sets how to install an npm
 * package with a command, the notes use npm install, and Bartleby reports that.
 */
export async function release(
	versionArg: string | undefined,
	options: ReleaseOptions,
	ctx: Context,
) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const retired = textSetting(config, "retired_on");
	if (retired !== undefined) throw errors.releaseRetired(CONFIG_FILE, retired);
	const versionFiles = await readVersionFiles(root, config);
	const { current, dynamicVersion } = versionFiles;
	const registries = await projectRegistries(config, root);
	const packageName = packageWithCommand(versionFiles, registries);
	if (options.installGlobally && packageName === undefined)
		throw errors.noCommandToInstall();
	const git = await readGit(root);
	const version = await chooseVersion(versionArg, current, !git, ctx);
	const install = chooseInstall(packageName, options, config, version);
	const installGlobally = install.globally;

	const plan = new Plan(root);
	planVersion(plan, versionFiles, version);
	planSettings(
		plan,
		config,
		versionFiles,
		version,
		registries,
		installGlobally,
	);

	const changelog = await readChangelog(root);
	const steps = git
		? await gitSteps(git, current, version, changelog)
		: versionSteps(current, version);
	let notes: Notes | undefined;
	if (version.stage !== "dev") {
		const installs = installCommands(
			versionFiles,
			registries,
			version,
			installGlobally,
		);
		const repository = textSetting(config, "repository") ?? "";
		notes = await planNotes(
			plan,
			changelog,
			version,
			installs,
			repository,
			ctx,
		);
	}
	const workflows = version.stage === "release" ? await ciPublishers(root) : {};
	const released: Released = {
		version,
		versionFiles,
		registries,
		steps,
		files: await editedFiles(plan),
		notes: notes && plan.display(notes.file),
		// Outside a git repository, there are no tags to go by.
		mayBeFirst: git !== undefined && !(await hasOtherRelease(git, version)),
		installGlobally,
	};
	const next = nextSteps(released, workflows);
	if (notes) {
		const saved = await planSteps(plan, path.dirname(notes.file), {
			title: `Next steps for ${formatVersion(version)}`,
			command: "bartleby release",
			steps: next,
		});
		next.push(report.stepsSaved(saved));
	}

	await runPlan(plan, { ...options, startAgain: "undo" }, ctx);
	const dryRun = options.dryRun ?? false;
	if (notes)
		warnLinks(notes.links, plan.display(notes.file), "release", dryRun, ctx);
	reportAssumptions(version, dynamicVersion, install.assumedFor, dryRun, ctx);
	if (!dryRun) printSteps(next, ctx);
}
