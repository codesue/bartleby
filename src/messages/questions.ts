import { stringify } from "smol-toml";
import type { SuggestedFlag } from "../inputs.js";
import { formatVersion, type NextVersion } from "../semver.js";
import { shellQuote } from "../shell.js";
import {
	type Change,
	contrastProblem,
	describeChange,
	githubNameRule,
	TAGLINE_LENGTH,
	topicRule,
} from "./shared.js";

export const questions = {
	/** The heading before each group of questions, in new and init. */
	step: (number: number, count: number, title: string) =>
		`Step ${number} of ${count}: ${title}`,
	steps: {
		project: "The project",
		author: "The author",
		publishing: "GitHub and publishing",
		page: "The project page",
	},
	name: "What's the project's name?",
	tagline: "What's its tagline?",
	taglineHint: `One line about what it does, up to ${TAGLINE_LENGTH} characters`,
	summary: "How would you describe it in two or three sentences?",
	summaryHint: "What it does, who it's for, and why you made it",
	add: "What do you want to add?",
	addChoices: {
		readme: { label: "README", hint: "README.md" },
		changelog: { label: "Changelog", hint: "CHANGELOG.md and RELEASING.md" },
		github: {
			label: "GitHub files",
			hint: "Issue and pull request templates, SECURITY.md, dependabot.yml, and a publish workflow",
		},
		site: {
			label: "Project page",
			hint: "site/index.md and a GitHub Pages workflow",
		},
		docs: {
			label: "Docs site",
			hint: "docs/index.md, and a project page if there isn't one",
		},
	},
	/** Why init doesn't tick something to begin with. */
	notTicked: {
		readme: "README.md already exists",
		changelog: "CHANGELOG.md and RELEASING.md already exist",
		github: "its files already exist",
		/** `directory` is site, or where the docs go, such as docs. */
		directoryExists: (directory: string) =>
			`there's already a ${directory}/ directory`,
		siteIgnored: ".gitignore ignores site/",
		/** `reason` is why the project page isn't ticked. */
		docsNeedPage: (reason: string) => `needs a project page, and ${reason}`,
	},
	/** `file` is package.json or pyproject.toml, and `name` is the license it names. */
	license: (file: string, name: string) =>
		`The license in ${file} is ${name}, but there's no license file. Add one?`,
	licenseChoices: {
		no: "No, this project has no license",
		yes: (title: string) => `Yes, add LICENSE with the ${title}`,
	},
	/** For a license Bartleby doesn't have the text of, such as GPL-3.0-only. */
	noLicenseFile: (file: string, name: string) =>
		`The license in ${file} is ${name}, but there's no license file, so Bartleby will write its files for a project with no license. Continue?`,
	noLicenseFileChoices: {
		no: "No, I'll add a license file first",
		yes: "Yes, this project has no license",
	},
	initial: "Which letter goes on the icon?",
	accent: "Which accent color do you want?",
	customAccent: "A custom hex color",
	customAccentHint: "Such as #8db872",
	lowContrast: (color: string, ratio: number, minimum: number) =>
		`With this accent, ${contrastProblem(color, ratio, minimum)}. Use it anyway?`,
	lowContrastChoices: { no: "No, pick another accent", yes: "Yes" },
	hex: "What's the hex color?",
	hexHint: "#8db872",
	path: "Where should the project go?",
	pathHint: "A new or empty directory, such as lantern",
	/** `directory` is the name of the current directory, which is empty. */
	currentPathHint: (directory: string) => `. (this directory, ${directory})`,
	registries: "Which registries will you publish it to, if any?",
	topics: "Which topics describe it on GitHub?",
	topicsHint: "Separated by commas, or leave it empty for none",
	title: "What's the post's title?",
	titleHint: "The file name comes from it",
	description: "How would you describe it in one sentence?",
	descriptionHint: "For search results and link previews, up to 160 characters",
	tags: "Which tags does it have?",
	tagsHint: "Separated by commas, or leave it empty for none",
	author: "Who's the author?",
	authorHint: "The name to credit, such as in the copyright notice",
	authorWebsite: "What's the author's website?",
	authorWebsiteHint: "The footer links to it, such as https://example.com",
	siteUrl: "What's the project page's address?",
	siteUrlHint: "https://you.github.io/project/",
	version: "Which version is this?",
	versionHints: {
		dev: "The next dev version, for the work that comes next",
		release: "The release",
		candidate: "A release candidate, to test before the release",
		patch: "Patch: fixes only",
	},
	otherVersion: "Another version",
	otherVersionHint: "Such as 0.2.0-dev.0",
	typedVersion: "Which version?",
	typedVersionHint: "0.2.0-dev.0",
	releaseVersion: "Which release is it about?",
	releaseVersionHint: "0.1.0",
	subject: "What's it about?",
	subjectHint: "The file name comes from it",
	repository: "What's the repository's address?",
	/** `file` is CHANGELOG.md. */
	unreleased: (file: string) =>
		`${file} lists changes under Unreleased that were never released. Retire the project without releasing them?`,
	unreleasedChoices: {
		no: "No, I'll release them first",
		yes: "Yes, leave them under Unreleased",
	},
	/** The title a farewell post starts with. */
	farewellTitle: (name: string) => `Retiring ${name}`,
	finalRelease: "What's the final release?",
	finalReleaseHint: "Such as 0.4.1, or leave it empty if there's none",
	alternative: "Is there a project to recommend instead?",
	alternativeHint: "Its name, or leave it empty for none",
	alternativeUrl: "What's its address?",
	alternativeUrlHint: "https://example.com, or leave it empty for no link",
	repositoryHint: "https://github.com/you/project",
	replace: (file: string, change: Change) =>
		`${file} already exists. Replacing it ${describeChange(change)}. Replace it?`,
	replaceChoices: { no: "No", yes: "Yes", show: "Show the changes" },
} as const;

/** Problems with an answer, shown under the question while it's asked. */
export const answerProblems = {
	empty: "Type a value, or press Escape to cancel.",
	multiline: "Keep it on one line.",
	notOneLetter: "Type one letter, such as B.",
	notInCharter:
		"The bundled Charter font doesn't have that letter. Try one from the Latin alphabet.",
	notHex: "Type a hex color, such as #8db872.",
	notPath: "Type a directory name, such as demo.",
	noSlug: "Use at least one letter or digit, so the post gets a file name.",
	notWebsite:
		"Type a full address that starts with https:// or http://, such as https://example.com.",
	notRepository:
		"Type a full address that starts with https:// or http://, such as https://github.com/you/project.",
	notRepositoryName: `Check the address: ${githubNameRule}.`,
	notTopic: (topic: string) =>
		`GitHub doesn't accept "${topic}" as a topic. ${topicRule}`,
	tooManyTopics: "A GitHub repository can have up to 20 topics.",
	notVersion: "Type a version such as 0.1.0, 0.1.0-rc.0, or 0.2.0-dev.0.",
	notNewer: (current: string) => `Type a version after ${current}.`,
	/** A release version going on to another minor version's candidate or release. */
	mainHoldsRelease: (dev: string) =>
		`Type a patch, or on main, set a dev version first, such as ${dev}.`,
	notRelease:
		"Type a release, such as 0.1.0, not a release candidate or dev version.",
	notFinalRelease:
		"Type a release, such as 0.4.1, or leave it empty if there's none.",
} as const;

/**
 * What Bartleby would have offered if it could ask, for the end of an error:
 * each value, ready to paste, and a note on where it came from. Empty when
 * there's nothing to suggest.
 */
function suggestionList(values: [value: string, note: string][]): string {
	if (values.length === 0) return "";
	const lines = values.map(([value, note]) => `  ${value} (${note})`);
	return `\n\nBartleby suggests:\n${lines.join("\n")}`;
}

/** The suggestions at the end of an error about something that's missing. */
export const suggestions = {
	/** Such as --name Lantern (from README.md). */
	flags: (suggested: SuggestedFlag[]) =>
		suggestionList(
			suggested.map(({ flag, value, from }) => [
				`${flag} ${shellQuote(value)}`,
				`from ${from}`,
			]),
		),
	/** Lines for bartleby.toml, such as initial = "L" (from the first letter of the name). */
	settings: (suggested: SuggestedFlag[]) =>
		suggestionList(
			suggested.map(({ flag, value, from }) => {
				const key = flag.slice(2).replaceAll("-", "_");
				return [stringify({ [key]: value }).trim(), `from ${from}`];
			}),
		),
	/** Such as 0.2.1 (patch: fixes only). */
	versions: (versions: NextVersion[]) =>
		suggestionList(
			versions.map(({ kind, version }) => {
				const hint = questions.versionHints[kind];
				const note = hint.charAt(0).toLowerCase() + hint.slice(1);
				return [formatVersion(version), note];
			}),
		),
};
