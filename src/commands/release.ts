// bartleby release: sets a new version in the project's version files. A
// release candidate also gets release notes, and a release also moves what's
// under Unreleased in the changelog under its version. Bartleby prints the git
// commands and never runs them.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import {
	CHANGELOG_FILE,
	moveUnreleased,
	readChangelog,
	unreleased,
} from "../changelog.js";
import { listSetting, readProjectConfig } from "../config.js";
import type { Context } from "../context.js";
import {
	addDraftsCommand,
	DRAFTS_FOLDER,
	planDraftsIgnore,
} from "../gitignore.js";
import { errors, problems, questions, report } from "../messages.js";
import { Plan, run, type WriteOptions } from "../plan.js";
import {
	detectRegistries,
	isRegistry,
	type Registry,
	sortRegistries,
} from "../registries.js";
import {
	compareVersions,
	formatPypiVersion,
	formatVersion,
	nextVersions,
	parseVersion,
	type Version,
} from "../semver.js";
import { render } from "../templates.js";
import { readVersionFiles } from "../versions.js";
import { localDate } from "./draft/inputs.js";

const OTHER = "other";

/** A version from the argument, which must come after `current`. */
function versionArgument(value: string, current: Version): Version {
	const version = parseVersion(value);
	if (!version) throw errors.invalidVersion(value.trim());
	if (compareVersions(version, current) <= 0) {
		const [suggestion] = nextVersions(current);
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
	saved: string[] | undefined,
): Promise<Registry[]> {
	if (saved === undefined) return detectRegistries(root);
	return sortRegistries(saved.filter(isRegistry));
}

async function readOptional(file: string): Promise<string | undefined> {
	try {
		return await readFile(file, "utf8");
	} catch {
		return undefined;
	}
}

/**
 * The commands that install this version from each registry, such as
 * npm install -g @codesue/bartleby@0.1.0. A registry whose file has no
 * package name gets none.
 */
async function installCommands(
	root: string,
	registries: Registry[],
	version: Version,
): Promise<string[]> {
	const commands: string[] = [];
	if (registries.includes("npm")) {
		const text = await readOptional(path.join(root, "package.json"));
		const manifest = text
			? (JSON.parse(text) as { name?: unknown; bin?: unknown })
			: {};
		if (typeof manifest.name === "string") {
			const global = manifest.bin === undefined ? "" : " -g";
			commands.push(
				`npm install${global} ${manifest.name}@${formatVersion(version)}`,
			);
		}
	}
	if (registries.includes("pypi")) {
		const text = await readOptional(path.join(root, "pyproject.toml"));
		const project = text
			? ((parse(text).project ?? {}) as { name?: unknown })
			: {};
		if (typeof project.name === "string")
			commands.push(
				`pip install ${project.name}==${formatPypiVersion(version)}`,
			);
	}
	return commands;
}

/**
 * The command that publishes to npm. npm publishes a scoped package, such as
 * @codesue/bartleby, as private unless told otherwise, so a scoped package
 * gets --access public, unless package.json's publishConfig sets the access.
 */
async function npmPublishCommand(root: string): Promise<string> {
	const text = await readOptional(path.join(root, "package.json"));
	const manifest = text
		? (JSON.parse(text) as {
				name?: unknown;
				publishConfig?: { access?: unknown };
			})
		: {};
	const scoped =
		typeof manifest.name === "string" && manifest.name.startsWith("@");
	if (!scoped) return "npm publish";
	if (manifest.publishConfig?.access !== undefined) return "npm publish";
	return "npm publish --access public";
}

/** The commands that publish the release to each registry. */
async function publishCommands(
	root: string,
	registries: Registry[],
): Promise<string[]> {
	const commands: string[] = [];
	if (registries.includes("npm")) commands.push(await npmPublishCommand(root));
	if (registries.includes("pypi"))
		commands.push("python -m build && python -m twine upload dist/*");
	return commands;
}

const SAFE_PATH = /^[\w./@-]+$/;
const shellPath = (file: string) => (SAFE_PATH.test(file) ? file : `"${file}"`);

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
	const { files, current, versionFromTag } = await readVersionFiles(
		root,
		config,
	);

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
			`sets version to ${file.file === "pyproject.toml" ? formatPypiVersion(version) : formatted}`,
		);

	let notes: string | undefined;
	let addsIgnore = false;
	const global = await ctx.globalIgnore();
	const registries = await releaseRegistries(
		root,
		listSetting(config, "registries"),
	);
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
				? await installCommands(root, registries, version)
				: [];
		plan.write(
			notes,
			await render("release/release-notes.md.njk", { changes, installs }),
		);
		addsIgnore = await planDraftsIgnore(plan, root, global);
	}

	const outcomes = await run(plan, options, ctx);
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
			.map((outcome) => shellPath(outcome.display));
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
			const tag = `v${formatted}`;
			commands.push(
				`git tag -a ${tag} -m "${commit}"`,
				"git push --follow-tags",
				`gh release create ${tag} --notes-file ${shellPath(plan.display(notes ?? ""))}`,
				...(await publishCommands(root, registries)),
			);
		}
		lines.push(report.releaseNext(notes && plan.display(notes), commands));
	}
	for (const line of lines) ctx.stdout.write(`${line}\n`);
}
