// bartleby release: sets a new version in the project's version files. A
// release candidate also gets release notes, and a release also moves what's
// under Unreleased in the changelog under its version. Bartleby prints the git
// commands and never runs them.
import path from "node:path";
import {
	CHANGELOG_FILE,
	moveUnreleased,
	readChangelog,
	unreleased,
} from "../changelog.js";
import { type ProjectConfig, readProjectConfig } from "../config.js";
import type { Context } from "../context.js";
import {
	addDraftsCommand,
	DRAFTS_FOLDER,
	planDraftsIgnore,
} from "../gitignore.js";
import { localDate } from "../inputs.js";
import { errors, problems, questions, report } from "../messages.js";
import { Plan, runPlan, type WriteOptions } from "../plan.js";
import {
	detectRegistries,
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
			await render("release/release-notes.md.njk", { changes, installs }),
		);
		addsIgnore = await planDraftsIgnore(plan, root, global);
	}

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
				...publishCommands(versionFiles, registries),
			);
		}
		lines.push(report.releaseNext(shownNotes, commands));
	}
	for (const line of lines) ctx.stdout.write(`${line}\n`);
}
