import type { FoundLink } from "../commands/build/links.js";
import { BartlebyError, EXIT_USAGE } from "../errors.js";
import {
	githubNameRule,
	linkLines,
	listWords,
	topicRule,
	webAddress,
} from "./shared.js";

/** A shell reads an unquoted # as the start of a comment, so it drops a color such as #8db872. */
const quoteHex =
	"In a shell, quote a color that starts with #, as in --accent '#8db872'.";

/** Why Bartleby didn't ask for a missing value. */
const noQuestions = {
	outsideTerminal: "Bartleby only asks questions when it runs in a terminal",
	withNoInput: "--no-input turns off questions",
};

/**
 * What to do about a command that stopped partway, after it changed the files
 * in `written`.
 */
const stoppedPartway = {
	/** A command that does the rest when you run it again. */
	rerun: (written: string[]) =>
		`The command stopped partway, after it changed ${listWords(written)}. Fix that, then run the same command again to finish.`,
	/** A command that can't run on a project it already changed, such as release. */
	undo: (written: string[]) =>
		`The command stopped partway, after it changed ${listWords(written)}. Fix that and undo those changes, then run the command again.`,
	/** A command that needs an empty directory. The lines before the error name the files. */
	delete: () =>
		"The command stopped partway. Fix that and delete the files it wrote, then run the command again.",
} as const;

/** How a command that stopped partway can start again. */
export type StartAgain = keyof typeof stoppedPartway;

export const errors = {
	invalidValue: (flag: string, problem: "empty" | "multiline") =>
		new BartlebyError(
			`Could not use the value of ${flag}`,
			problem === "empty" ? "it's empty" : "it has a line break in it",
			problem === "empty"
				? `Pass ${flag} with some text, or leave it out to be asked in a terminal.`
				: `Pass ${flag} with the text on one line.`,
			EXIT_USAGE,
		),
	badConfig: (file: string, line: number, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			`line ${line} isn't valid TOML (${reason})`,
			`Fix line ${line} of ${file}, then run the command again.`,
		),
	badConfigValue: (file: string, key: string) =>
		new BartlebyError(
			`Could not read ${key} from ${file}`,
			"it should be text in quotes",
			`Change it to ${key} = "...", or delete that line to be asked for it, then run the command again.`,
		),
	/** `flags` are the ones that are missing a value as well. `suggested` is one of suggestions. */
	missingArgument: (
		argument: string,
		example: string,
		noInput = false,
		flags: string[] = [],
		suggested = "",
	) => {
		let what = `Missing the ${argument}`;
		let pass = `Pass it after the command, as in ${example}`;
		if (flags.length > 0) {
			const one = flags.length === 1;
			what += `, and ${one ? "a value" : "values"} for ${listWords(flags)}`;
			pass = `Pass ${one ? "both" : "them all"}, as in ${example} ${flags[0]} VALUE`;
		}
		return new BartlebyError(
			what,
			noInput ? noQuestions.withNoInput : noQuestions.outsideTerminal,
			noInput
				? `${pass}, or leave out --no-input to be asked for ${flags.length > 0 ? "them" : "it"}.${suggested}`
				: `${pass}, or run the command in a terminal.${suggested}`,
			EXIT_USAGE,
		);
	},
	invalidPath: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the path`,
			"it has no directory name in it",
			"Pass a directory name, as in bartleby new demo.",
			EXIT_USAGE,
		),
	/** An empty directory flag, such as --out "". */
	emptyDirectory: (flag: string) =>
		new BartlebyError(
			`Could not use the value of ${flag}`,
			"it's empty",
			`Pass ${flag} with a directory, such as ${flag} public, or leave it out.`,
			EXIT_USAGE,
		),
	invalidInitial: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the initial`,
			"it should be exactly one letter",
			"Pass one letter, such as B.",
			EXIT_USAGE,
		),
	letterNotInFont: (letter: string) =>
		new BartlebyError(
			`Could not draw "${letter}" on the icon`,
			"the bundled Charter font doesn't have that letter",
			"Pick a letter Charter has, such as one from the Latin alphabet.",
		),
	invalidAccent: (value: string, names: string) =>
		new BartlebyError(
			`Could not use "${value}" as the accent`,
			`it isn't one of ${names}, or a hex color`,
			`Pass an accent name, or a hex color such as 8db872. ${quoteHex}`,
			EXIT_USAGE,
		),
	badConfigList: (file: string, key: string) =>
		new BartlebyError(
			`Could not read ${key} from ${file}`,
			"it should be a list of text in quotes",
			`Change it to ${key} = ["..."], or delete that line, then run the command again.`,
		),
	badConfigBoolean: (file: string, key: string) =>
		new BartlebyError(
			`Could not read ${key} from ${file}`,
			"it should be true or false, with no quotes",
			`Change it to ${key} = true or ${key} = false, then run the command again.`,
		),
	/** `known` is "MIT and Apache-2.0"; `choices` is "--license MIT or --license Apache-2.0". */
	unknownLicense: (value: string, known: string, choices: string) =>
		new BartlebyError(
			`Could not use "${value}" as the license`,
			`Bartleby has the text of ${known} only`,
			`Pass ${choices}, or leave it out for no license.`,
			EXIT_USAGE,
		),
	/** `title` is the license from --license, and `file` is the project's license file. */
	licenseExists: (title: string, file: string) =>
		new BartlebyError(
			`Could not add the ${title}`,
			`this project already has a different license in ${file}`,
			`Leave out --license to keep the license in ${file}.`,
			EXIT_USAGE,
		),
	/** `known` is "readme, changelog, github, site, and docs". */
	unknownChoice: (value: string, known: string) =>
		new BartlebyError(
			`Could not add "${value}"`,
			`bartleby init can add ${known}`,
			"Pass one or more of them, separated by commas, as in --add readme,changelog.",
			EXIT_USAGE,
		),
	/** `choices` is what uses the flag, such as "readme or site". */
	unusedFlag: (flag: string, choices: string) =>
		new BartlebyError(
			`Could not use ${flag}`,
			"nothing you chose to add uses it",
			`Leave out ${flag}, or also add ${choices}.`,
			EXIT_USAGE,
		),
	/** For add docs, in a project that has a page. */
	pageOnlyFlag: (flag: string) =>
		new BartlebyError(
			`Could not use ${flag}`,
			"only a new project page uses it, and this project has site/index.md",
			`Leave out ${flag}. To change a saved setting, edit bartleby.toml.`,
			EXIT_USAGE,
		),
	noCommandToInstall: () =>
		new BartlebyError(
			"Could not use --install-globally",
			"this project has no npm package with a command",
			'Leave it out. If there is one, make sure that registries in bartleby.toml includes "npm" and that package.json has bin, then run the command again.',
			EXIT_USAGE,
		),
	invalidRegistries: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the registries`,
			"Bartleby knows npm and pypi",
			"Pass --registries npm, --registries pypi, --registries npm,pypi, or --registries none.",
			EXIT_USAGE,
		),
	cannotReadFile: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			reason,
			"Fix that, then run the command again.",
		),
	directoryNotEmpty: (directory: string) =>
		new BartlebyError(
			`Could not make a new project in ${directory}`,
			"that directory already has files in it",
			`Pick a directory that doesn't exist yet, or run bartleby init in ${directory} to add Bartleby to the project there.`,
		),
	directoryIsFile: (directory: string) =>
		new BartlebyError(
			`Could not make a new project in ${directory}`,
			"a file with that name is already there",
			"Pick another directory name.",
		),
	badSavedValue: (file: string, key: string, value: string, expected: string) =>
		new BartlebyError(
			`Could not use ${key} = "${value}" from ${file}`,
			`it should be ${expected}`,
			`Fix that line of ${file}, or delete it to be asked again, then run the command again.`,
		),
	/** `known` is "docs, code, changelog, and issues". */
	unknownFooterLink: (file: string, value: string, known: string) =>
		new BartlebyError(
			`Could not use "${value}" in footer_links from ${file}`,
			`the footer can link to ${known}`,
			`Take "${value}" out of footer_links, then run the command again.`,
		),
	/** `noInput` is true when --no-input, not the lack of a terminal, kept Bartleby from asking. `suggested` is one of suggestions. */
	missingValues: (flags: string[], noInput = false, suggested = "") => {
		const one = flags.length === 1;
		const pass = one
			? `Pass ${flags[0]} with a value`
			: "Pass each one with a value";
		return new BartlebyError(
			one
				? `Missing a value for ${flags[0]}`
				: `Missing values for ${listWords(flags)}`,
			noInput ? noQuestions.withNoInput : noQuestions.outsideTerminal,
			noInput
				? `${pass}, or leave out --no-input to be asked for ${one ? "it" : "them"}.${suggested}`
				: `${pass}, or run the command in a terminal.${suggested}`,
			EXIT_USAGE,
		);
	},
	invalidWebsite: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the author website`,
			`it should be ${webAddress}`,
			`Pass ${flag} with a full address, such as ${flag} https://example.com.`,
			EXIT_USAGE,
		),
	invalidSiteUrl: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the site's address`,
			`it should be ${webAddress}`,
			`Pass ${flag} with the site's full address, such as ${flag} https://you.github.io/project/.`,
			EXIT_USAGE,
		),
	invalidDate: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the date`,
			"it should be a real day, written as YYYY-MM-DD",
			"Pass a date such as 2026-12-16, or leave out --date to use today's.",
			EXIT_USAGE,
		),
	emptySlug: (title: string) =>
		new BartlebyError(
			`Could not make a file name from "${title}"`,
			"it has no letters or digits",
			"Use a title with at least one letter or digit.",
			EXIT_USAGE,
		),
	/**
	 * `edited` are the files with edits that changing `settings` would replace,
	 * and `using` are all the files that would change with them. `discarded` are
	 * the files with edits that --force replaces.
	 */
	wouldLoseEdits: (
		settings: string[],
		edited: string[],
		using: string[],
		discarded: string[],
	) =>
		new BartlebyError(
			`Could not change ${listWords(settings)}`,
			`replacing ${listWords(edited)} could lose your edits`,
			[
				`Nothing was written. To keep your edits, change ${listWords([...using, "bartleby.toml"])} by hand.`,
				`Or run the command again with --force, which discards everything you wrote in ${listWords(discarded)}.`,
			].join("\n"),
		),
	/** `files` are the ones that Bartleby wrote for the old values of `settings`. */
	deleteFirst: (settings: string[], files: string[]) =>
		new BartlebyError(
			`Could not change ${listWords(settings)}`,
			`the project wouldn't need ${listWords(files)} anymore, and Bartleby never deletes a file`,
			`Nothing was written. Delete ${listWords(files)}, then run the command again.`,
		),
	pathIsDirectory: (file: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			"a directory with that name is already there",
			"Move or rename that directory, then run the command again.",
		),
	pathUnderFile: (file: string, parent: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			`${parent} is a file, so it can't hold other files`,
			`Move or rename ${parent}, then run the command again.`,
		),
	/** `written` are the files that the command changed before it got to `file`. */
	cannotWrite: (
		file: string,
		reason: string,
		written: string[] = [],
		startAgain: StartAgain = "rerun",
	) =>
		new BartlebyError(
			`Could not write ${file}`,
			reason,
			written.length === 0
				? "Nothing was written. Fix that, then run the command again."
				: stoppedPartway[startAgain](written),
		),
	badVersionFile: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			reason,
			`Fix ${file}, then run the command again.`,
		),
	/** From build site. `keys` are the settings, such as author_website. */
	missingSettings: (file: string, keys: string[]) => {
		const it = keys.length === 1 ? "it" : "them";
		return new BartlebyError(
			`Could not find ${listWords(keys, "or")} in ${file}`,
			`bartleby build site needs ${it} for the project page, and never asks for settings`,
			`Run bartleby update in a terminal to be asked for ${it}, or add ${it} to ${file}, then run bartleby build site again.`,
		);
	},
	/** From update. `noInput` is true when --no-input, not the lack of a terminal, kept Bartleby from asking. `suggested` is one of suggestions. */
	missingPageSettings: (
		file: string,
		keys: string[],
		noInput = false,
		suggested = "",
	) => {
		const it = keys.length === 1 ? "it" : "them";
		return new BartlebyError(
			`Could not find ${listWords(keys, "or")} in ${file}`,
			`the project page needs ${it}, and ${noInput ? noQuestions.withNoInput : noQuestions.outsideTerminal}`,
			noInput
				? `Leave out --no-input to be asked for ${it}, or add ${it} to ${file} first.${suggested}`
				: `Run bartleby update in a terminal to be asked for ${it}, or add ${it} to ${file} first.${suggested}`,
			EXIT_USAGE,
		);
	},
	/** `range` is what the project's Pages workflow runs, such as ^0.4.0. */
	projectIsNewer: (command: string, range: string, version: string) =>
		new BartlebyError(
			`Could not ${command} this project with Bartleby ${version}`,
			`its Pages workflow runs a later version, ${range}`,
			`Install the newest Bartleby with npm install -g @codesue/bartleby, then run bartleby ${command} again.`,
		),
	nothingToCheck: () =>
		new BartlebyError(
			"Could not check this directory",
			"it has no files from Bartleby",
			"Run bartleby check in the project's top-level directory, or run bartleby init to add Bartleby to this project.",
		),
	nothingToUpdate: () =>
		new BartlebyError(
			"Could not update this directory",
			"it has no files that Bartleby updates",
			"Run bartleby update in the project's top-level directory, or run bartleby init to add Bartleby to this project.",
		),
	noSitePage: (file: string) =>
		new BartlebyError(
			`Could not find ${file}`,
			"bartleby build site turns it into the project page",
			"Run bartleby add site to write it, then run bartleby build site again.",
		),
	noSiteTitle: (file: string) =>
		new BartlebyError(
			`Could not find a # title in ${file}`,
			"the project page takes its title from it",
			`Start ${file} with a line such as # Lantern, then run bartleby build site again.`,
		),
	/** From preview site. `file` is the site's first page, in `directory`. */
	noBuiltSite: (file: string, directory: string) =>
		new BartlebyError(
			`Could not find ${file}`,
			`bartleby preview site shows the site in ${directory}`,
			"To add a page with Bartleby, run bartleby add site. To build it, run bartleby build site.",
		),
	/** `file` is the docs' index.md, which docs_directory in bartleby.toml says is there. */
	noDocsIndex: (file: string) =>
		new BartlebyError(
			`Could not find ${file}`,
			"it's the first page of the docs, and docs_directory in bartleby.toml says where they are",
			`Add ${file}, or delete docs_directory, then run bartleby build site again.`,
		),
	/** `line` is the line of `file`, the docs' index.md, with something else on it. */
	notOnlyLink: (file: string, line: number) =>
		new BartlebyError(
			`Could not read the contents in ${file}`,
			`line ${line} has something other than a link to a page`,
			"Under Contents, use only ### headings and lists of links to your pages, such as - [Install](install.md). Put anything else in another section, then run bartleby build site again.",
		),
	noDocsTitle: (file: string) =>
		new BartlebyError(
			`Could not find a # title in ${file}`,
			"its page in the docs takes its title from it",
			`Start ${file} with a line such as # Install, then run bartleby build site again.`,
		),
	/** Two pages that `index`, the docs' index.md, lists. `address` is relative to the project page's. */
	sameAddress: (file: string, other: string, address: string, index: string) =>
		new BartlebyError(
			`Could not build ${file}`,
			`${other} has the same address on the site, ${address}`,
			`Rename one of them, or take it off the list in ${index}, then run bartleby build site again.`,
		),
	/** The links in site/index.md and the docs to files that don't exist. There's at least one. */
	brokenLinks: (links: FoundLink[]) => {
		const [first, second] = links;
		if (first && !second)
			return new BartlebyError(
				`Could not build the page from ${first.file}`,
				`line ${first.line} links to ${first.url}, and there's no such file`,
				"Fix the link or add the file, then run bartleby build site again.",
			);
		return new BartlebyError(
			"Could not build the site",
			`${links.length} links go to files that don't exist`,
			[
				...linkLines(links),
				"Fix each link or add its file, then run bartleby build site again.",
			].join("\n"),
		);
	},
	/** A file in site/ has the same name as one build site writes itself. `directory` is _site/. */
	siteFileClash: (file: string, output: string, directory: string) =>
		new BartlebyError(
			`Could not copy ${file} into ${directory}`,
			`bartleby build site writes its own ${output}`,
			`Rename or remove ${file}, then run bartleby build site again.`,
		),
	/** A file in site/ would go in the directory in _site/ that's only for Bartleby's files. `directory` is _site/. */
	siteFileReserved: (file: string, reserved: string, directory: string) =>
		new BartlebyError(
			`Could not copy ${file} into ${directory}`,
			`${reserved} there is only for Bartleby's own files`,
			`Move ${file} to another directory in site/, then run bartleby build site again.`,
		),
	invalidRepository: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the repository`,
			`it should be ${webAddress}`,
			`Pass ${flag} with the repository's address, such as ${flag} https://github.com/you/project.`,
			EXIT_USAGE,
		),
	/** For an address on GitHub that can't be a repository's. */
	invalidRepositoryName: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the repository`,
			githubNameRule,
			`Pass ${flag} with the repository's address, such as ${flag} https://github.com/you/project.`,
			EXIT_USAGE,
		),
	/** The same, for the address in bartleby.toml. */
	badSavedRepository: (file: string, value: string) =>
		new BartlebyError(
			`Could not use repository = "${value}" from ${file}`,
			githubNameRule,
			`Fix that line of ${file}, then run the command again.`,
		),
	invalidTopic: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as a topic`,
			"GitHub doesn't accept it",
			`${topicRule} Separate topics with commas, as in --topics css,fonts, or pass --topics "" for no topics.`,
			EXIT_USAGE,
		),
	tooManyTopics: (count: number) =>
		new BartlebyError(
			`Could not use ${count} topics`,
			"a GitHub repository can have up to 20",
			"Pass 20 or fewer, separated by commas.",
			EXIT_USAGE,
		),
	badSavedTopic: (file: string, topic: string) =>
		new BartlebyError(
			`Could not use the topic "${topic}" from ${file}`,
			"GitHub doesn't accept it",
			`Change it in ${file}, then run the command again. ${topicRule}`,
		),
	tooManySavedTopics: (file: string, count: number) =>
		new BartlebyError(
			`Could not use the ${count} topics from ${file}`,
			"a GitHub repository can have up to 20",
			`Remove some from ${file}, then run the command again.`,
		),
	invalidVersion: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the version`,
			"Bartleby writes versions such as 0.1.0, 0.1.0-rc.0, and 0.2.0-dev.0",
			"Pass a version in one of those forms, such as bartleby release 0.1.0.",
			EXIT_USAGE,
		),
	/** A version file holds a version in a form Bartleby doesn't write, such as 1.0.0-beta.1. */
	unknownVersionForm: (file: string, value: string) =>
		new BartlebyError(
			`Could not read the version in ${file}`,
			`Bartleby reads versions such as 0.1.0, 0.1.0-rc.0, and 0.2.0-dev.0, and "${value}" isn't one`,
			`Change it in ${file} to one of those forms, then run the command again.`,
		),
	cannotSetVersion: (file: string) =>
		new BartlebyError(
			`Could not set the version in ${file}`,
			"Bartleby can't change it the way it's written",
			`Under [project] in ${file}, write the version on a line such as version = "0.1.0", then run the command again.`,
		),
	noVersion: (file: string) =>
		new BartlebyError(
			`Could not find the project's version in package.json, pyproject.toml, or ${file}`,
			"none of them has one",
			`Add version = "0.1.0-dev.0" to ${file}, or a version to package.json or pyproject.toml, then run the command again.`,
		),
	/**
	 * Each file's version as the file writes it. `fix` says how to make them
	 * agree: each version written the way the other file writes versions, or,
	 * when `fileB` is bartleby.toml, deleting its version line.
	 */
	versionsDisagree: (
		fileA: string,
		versionA: string,
		fileB: string,
		versionB: string,
		fix: { aInB: string; bInA: string } | "deleteB",
	) =>
		new BartlebyError(
			`Could not tell whether the version is ${versionA} or ${versionB}`,
			`${fileA} says ${versionA} and ${fileB} says ${versionB}`,
			fix === "deleteB"
				? `If ${versionA} is right, delete the version line from ${fileB}. If not, set the version in ${fileA} to ${versionB}. Then run the command again.`
				: `Set the version in ${fileB} to ${fix.aInB}, or the one in ${fileA} to ${fix.bInA}, whichever is right. Then run the command again.`,
		),
	versionNotNewer: (value: string, current: string, example: string) =>
		new BartlebyError(
			`Could not release ${value}`,
			`it isn't after the current version, ${current}`,
			`Pass a later version, such as bartleby release ${example}.`,
			EXIT_USAGE,
		),
	/** A release version going on to another minor version's candidate or release, which only main does. */
	mainHoldsRelease: (value: string, current: string, dev: string) =>
		new BartlebyError(
			`Could not release ${value} after ${current}`,
			"a release branch holds one minor version, and main should hold a dev version",
			`If you're on main, set a dev version first with bartleby release ${dev}, then release ${value}.`,
			EXIT_USAGE,
		),
	/** The version goes on another branch, `expected`. */
	wrongBranch: (
		version: string,
		branch: string | undefined,
		expected: string,
	) =>
		new BartlebyError(
			`Could not release ${version} on ${branch ?? "a detached HEAD"}`,
			`it goes on ${expected}`,
			`Switch to it with git switch ${expected}, then run bartleby release again.`,
		),
	noChangelogToRelease: (file: string) =>
		new BartlebyError(
			`Could not find ${file}`,
			"the release notes come from what it lists under Unreleased",
			"Run bartleby add changelog, list what changed under Unreleased, then run bartleby release again.",
		),
	/**
	 * A patch whose release branch, `expected`, doesn't exist. `minor` is its
	 * minor version, such as 0.3, and `tag` is that version's last release, if
	 * it has a tag.
	 */
	noReleaseBranch: (
		version: string,
		branch: string | undefined,
		expected: string,
		minor: string,
		tag: string | undefined,
	) =>
		new BartlebyError(
			`Could not release ${version} on ${branch ?? "a detached HEAD"}`,
			`it goes on ${expected}, which doesn't exist yet`,
			`${tag ? "" : `Find the commit of the last ${minor} release. `}Start ${expected} from ${tag ?? "it"} with git switch -c ${expected} ${tag ?? "COMMIT"}, cherry-pick the fix onto it, then run bartleby release again.`,
		),
	/** `version` is the release from --release-version, if it was passed. */
	noChangelogToDraft: (file: string, version?: string) =>
		new BartlebyError(
			`Could not find ${file}`,
			"the draft lists what changed from the release's section in it",
			`Run bartleby add changelog and ${version ? `bartleby release ${version}` : "bartleby release"}, then run this command again.`,
		),
	noUnreleased: (file: string) =>
		new BartlebyError(
			`Could not find an Unreleased section in ${file}`,
			"bartleby release takes what changed from under ## Unreleased",
			`Add a ## Unreleased heading above the latest version in ${file}, list what changed under it, then run bartleby release again.`,
		),
	emptyUnreleased: (file: string) =>
		new BartlebyError(
			`Nothing is listed under Unreleased in ${file}`,
			"the release notes come from what's listed there",
			"List what changed since the last version under ## Unreleased, then run bartleby release again.",
		),
	notInChangelog: (file: string, version: string) =>
		new BartlebyError(
			`Could not find ${version} in ${file}`,
			`the draft lists what changed from its ## ${version} section`,
			`Run bartleby release ${version} first, or check the version you passed to --release-version.`,
		),
	/** `release` is the release the candidate or dev version leads to, such as 0.1.0. */
	notARelease: (value: string, release: string) =>
		new BartlebyError(
			`Could not draft an announcement for ${value}`,
			"announcements are for releases, not release candidates or dev versions",
			`Pass a release, such as --release-version ${release}, after it's out.`,
			EXIT_USAGE,
		),
	/** A flag the command doesn't take. `similar` is a flag it takes with a similar name. */
	unknownOption: (flag: string, command: string, similar?: string) =>
		new BartlebyError(
			`Could not use ${flag}`,
			`${command} doesn't take it`,
			similar ? `Did you mean ${similar}?` : `Leave out ${flag}.`,
			EXIT_USAGE,
		),
	/** `known` is "new, init, ..., or update". `similar` is a command with a similar name. */
	unknownCommand: (
		name: string,
		command: string,
		known: string,
		similar?: string,
	) =>
		new BartlebyError(
			`Could not run ${command} ${name}`,
			`${name} isn't one of ${known}`,
			similar ? `Did you mean ${command} ${similar}?` : "Pick one of those.",
			EXIT_USAGE,
		),
	/** A flag at the end of the line, with no value after it. `syntax` is how help shows it, such as --initial <letter>. */
	flagWithoutValue: (syntax: string) => {
		const flag = syntax.split(" ")[0];
		let next = `Put the value right after the flag, as in ${syntax}.`;
		// An unquoted --accent #8db872 reaches Bartleby as --accent alone.
		if (flag === "--accent") next = `${next} ${quoteHex}`;
		return new BartlebyError(
			`Missing a value for ${flag}`,
			"nothing comes after it",
			next,
			EXIT_USAGE,
		);
	},
	/** `value` is the first argument past the ones the command takes, and `argument` is the one it takes, if any, such as path. */
	extraArgument: (value: string, command: string, argument?: string) =>
		new BartlebyError(
			`Could not use "${value}"`,
			argument
				? `${command} takes only one ${argument}`
				: `${command} takes no arguments`,
			"If it's part of a value with spaces, put the whole value in quotes. If not, leave it out.",
			EXIT_USAGE,
		),
	/** `date` is when the project was retired, from `file`. */
	alreadyRetired: (file: string, date: string) =>
		new BartlebyError(
			`This project was retired on ${date}`,
			`${file} says so, and the notice goes in only once`,
			"To write a farewell post, run bartleby draft post farewell.",
		),
	/** `date` is when the project was retired, from `file`. */
	releaseRetired: (file: string, date: string) =>
		new BartlebyError(
			`This project was retired on ${date}`,
			`${file} says so, and a retired project gets no new releases`,
			`To release it again, delete the notice and the Retired section that bartleby retire added, and the settings it added to ${file}: retired_on, final_release, alternative, and alternative_url. Then run bartleby release again.`,
		),
	retireOffMain: (branch: string | undefined) =>
		new BartlebyError(
			`Could not retire this project on ${branch ?? "a detached HEAD"}`,
			"changes go on main first",
			"Switch to it with git switch main, then run bartleby retire again.",
		),
	/** `range` is what the project's Pages workflow runs, such as ^0.2.0. */
	oldRangeToRetire: (file: string, range: string, version: string) =>
		new BartlebyError(
			`Could not retire this project with Bartleby ${version}`,
			`${file} builds the page with Bartleby ${range}, which has no styles for the notice`,
			"Run bartleby update, commit the change, then run bartleby retire again.",
		),
	nothingToRetire: () =>
		new BartlebyError(
			"Could not retire this directory",
			"it has no README.md, CHANGELOG.md, or site/index.md for the notice",
			"Run bartleby retire in the project's top-level directory.",
		),
	invalidFinalRelease: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the final release`,
			"it should be a release such as 0.4.1, not a release candidate or dev version",
			"Pass --final-release with a release, or --final-release none if there's none.",
			EXIT_USAGE,
		),
	alternativeUrlAlone: () =>
		new BartlebyError(
			"Could not use --alternative-url",
			"it's the address of the project you name with --alternative",
			"Pass --alternative with the project's name too, or leave out --alternative-url.",
			EXIT_USAGE,
		),
	invalidAlternativeUrl: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the alternative's address`,
			`it should be ${webAddress}`,
			`Pass ${flag} with a full address, such as ${flag} https://example.com.`,
			EXIT_USAGE,
		),
	missingAsset: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file} from the Bartleby package`,
			reason,
			"Reinstall Bartleby with npm install -g @codesue/bartleby, then run the command again.",
		),
} as const;

/** Turns a Node file system error into a short reason. */
export function describeFsError(
	error: unknown,
	action: "read" | "write" = "write",
): string {
	const code = (error as NodeJS.ErrnoException | undefined)?.code;
	switch (code) {
		case "EACCES":
		case "EPERM":
			return action === "read"
				? "you don't have permission to read it"
				: "you don't have permission to write there";
		case "EROFS":
			return "the disk is read-only";
		case "ENOSPC":
			return "the disk is full";
		case "ENOENT":
			return "the file is missing";
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
