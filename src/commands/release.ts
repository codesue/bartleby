// bartleby release: sets a new version in the project's version files. A
// release candidate also gets release notes, and a release also moves what's
// under Unreleased in the changelog under its version. Bartleby prints the git
// commands and never runs them.
import { readdir } from "node:fs/promises";
import path from "node:path";
import {
	CHANGELOG_FILE,
	moveUnreleased,
	readChangelog,
	unreleased,
} from "../changelog.js";
import { type ProjectConfig, readProjectConfig } from "../config.js";
import type { Context } from "../context.js";
import { readIfExists } from "../files.js";
import {
	addDraftsCommand,
	DRAFTS_FOLDER,
	planDraftsIgnore,
} from "../gitignore.js";
import { localDate } from "../inputs.js";
import {
	describeFsError,
	errors,
	problems,
	questions,
	report,
} from "../messages.js";
import { Plan, runPlan, type WriteOptions } from "../plan.js";
import {
	detectRegistries,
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
	type Version,
} from "../semver.js";
import { shellQuote } from "../shell.js";
import { render } from "../templates.js";
import { readVersionFiles, type VersionFiles, writtenIn } from "../versions.js";

const OTHER = "other";

/** A version from the argument, which must come after `current`. */
function versionArgument(value: string, current: Version): Version {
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
	return version;
}

/** Asks which version comes next, offering the likely ones and a version you type. */
async function askVersion(current: Version, ctx: Context): Promise<Version> {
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
	if (answer !== OTHER) return versionArgument(answer, current);
	const typed = await ctx.prompter.text({
		message: questions.typedVersion,
		flag: "version",
		placeholder: questions.typedVersionHint,
		validate: (value) => {
			const version = parseVersion(value);
			if (!version) return problems.notVersion;
			if (compareVersions(version, current) <= 0)
				return problems.notNewer(formatVersion(current));
			return undefined;
		},
	});
	return versionArgument(typed, current);
}

/** The registries saved in .bartleby.toml, or else the ones the project's files show. */
async function releaseRegistries(
	root: string,
	config: ProjectConfig,
): Promise<Registry[]> {
	return savedRegistries(config) ?? detectRegistries(root);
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
		commands.push(
			`npm install${global} ${packageJson.name}@${formatVersion(version)}`,
		);
	}
	if (registries.includes("pypi") && typeof pyproject?.name === "string")
		commands.push(
			`pip install ${pyproject.name}==${formatPypiVersion(version)}`,
		);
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

/** A workflow that publishes to a registry, and whether it only stages npm releases for approval. */
interface CiPublisher {
	workflow: string;
	staged: boolean;
}

const WORKFLOWS = ".github/workflows";

/** The workflow files in .github/workflows, sorted, or none if there's no such folder. */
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

/**
 * The first workflow, by file name, that publishes to each registry, read
 * from the lines that run npm publish, npm stage publish, twine upload, or
 * the PyPI publish action. Comments and dry runs don't count.
 */
async function ciPublishers(
	root: string,
): Promise<Partial<Record<Registry, CiPublisher>>> {
	const publishers: Partial<Record<Registry, CiPublisher>> = {};
	for (const name of await workflowFiles(root)) {
		const workflow = `${WORKFLOWS}/${name}`;
		const text = await readIfExists(path.join(root, workflow), workflow);
		const lines = (text ?? "")
			.split("\n")
			.filter(
				(line) =>
					!line.trimStart().startsWith("#") && !line.includes("--dry-run"),
			);
		const npm = lines.find((line) => /\bnpm (stage )?publish\b/.test(line));
		if (npm && !publishers.npm)
			publishers.npm = { workflow, staged: npm.includes("npm stage publish") };
		const pypi = lines.some((line) => /pypi-publish|twine upload/.test(line));
		if (pypi && !publishers.pypi) publishers.pypi = { workflow, staged: false };
	}
	return publishers;
}

/**
 * What to do after pushing the tag for a registry a workflow publishes to,
 * with the commands that publish by hand in case a release is ever cut
 * without it.
 */
function ciPublishLines(
	registry: Registry,
	{ workflow, staged }: CiPublisher,
	versionFiles: VersionFiles,
): string {
	const label = REGISTRY_LABELS[registry].label;
	if (registry === "npm" && staged) {
		const name = versionFiles.packageJson?.name;
		const list =
			typeof name === "string" ? `npm stage list ${name}` : "npm stage list";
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

/**
 * Sets `VERSION` in the version files. For a release candidate it also
 * drafts release notes from what's under Unreleased, and for a release it
 * moves that under the new version in CHANGELOG.md.
 */
export async function release(
	versionArg: string | undefined,
	options: WriteOptions,
	ctx: Context,
) {
	const root = ctx.cwd;
	const config = await readProjectConfig(root);
	const versionFiles = await readVersionFiles(root, config);
	const { files, current, versionFromTag } = versionFiles;

	let version: Version;
	if (versionArg !== undefined) version = versionArgument(versionArg, current);
	else if (ctx.prompter.interactive) version = await askVersion(current, ctx);
	else
		throw errors.missingArgument(
			"version",
			"bartleby release 0.1.0",
			ctx.prompter.noInput,
		);
	const formatted = formatVersion(version);

	const plan = new Plan(root);
	for (const file of files)
		plan.edit(
			path.join(root, file.file),
			file.contents(version),
			`sets version to ${writtenIn(file.file, version)}`,
		);

	let notes: string | undefined;
	let addsIgnore = false;
	const global = await ctx.globalIgnore();
	const registries = await releaseRegistries(root, config);
	if (version.stage !== "dev") {
		const changelog = await readChangelog(root);
		if (!changelog) throw errors.noChangelogToRelease(CHANGELOG_FILE);
		const changes = unreleased(changelog);
		if (version.stage === "release")
			plan.edit(
				path.join(root, CHANGELOG_FILE),
				moveUnreleased(changelog, formatted, localDate(ctx.now)),
				`moves Unreleased under ${formatted}`,
			);
		notes = path.join(root, DRAFTS_FOLDER, formatted, "release-notes.md");
		const installs =
			version.stage === "release"
				? installCommands(versionFiles, registries, version)
				: [];
		plan.write(
			notes,
			await render("release/release-notes.md.njk", {
				changes,
				installs,
				candidate:
					version.stage === "rc"
						? {
								version: formatted,
								release: formatVersion({
									...version,
									stage: "release",
									number: 0,
								}),
							}
						: null,
			}),
		);
		addsIgnore = await planDraftsIgnore(plan, root, global);
	}

	const publishers =
		version.stage === "release" ? await ciPublishers(root) : {};
	const outcomes = await runPlan(plan, options, ctx);
	const shownNotes = notes && plan.display(notes);
	const lines: string[] = [];
	if (versionFromTag) lines.push(report.versionFromTag(`v${formatted}`));
	if (addsIgnore) lines.push(report.globalIgnoreTip(addDraftsCommand(global)));
	if (!options.preferNot) {
		// The files to commit: everything it changed, except the drafts git ignores.
		const changed = outcomes
			.filter(
				(outcome) =>
					outcome.status !== "unchanged" &&
					!outcome.status.startsWith("skip") &&
					outcome.file.path !== notes,
			)
			.map((outcome) => shellQuote(outcome.display));
		const commit =
			version.stage === "dev"
				? `chore: set version to ${formatted}`
				: `chore: release ${formatted}`;
		const commands = [
			`git add ${changed.join(" ")}`,
			`git commit -m "${commit}"`,
		];
		if (version.stage === "rc") commands.push("git push");
		if (version.stage === "release") {
			// Every stage but dev gets release notes, planned above.
			if (!shownNotes) throw new Error("A release always has release notes.");
			const tag = `v${formatted}`;
			commands.push(
				`git tag -a ${tag} -m "${commit}"`,
				"git push --follow-tags",
				`gh release create ${tag} --notes-file ${shellQuote(shownNotes)}`,
				...publishCommands(
					versionFiles,
					registries.filter((registry) => !publishers[registry]),
				),
			);
		}
		lines.push(report.releaseNext(shownNotes, commands));
		for (const registry of registries) {
			const publisher = publishers[registry];
			if (publisher)
				lines.push(ciPublishLines(registry, publisher, versionFiles));
		}
	}
	for (const line of lines) ctx.stdout.write(`${line}\n`);
}
