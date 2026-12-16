// Every message people see. Plain and specific, no jokes; see the voice guide.
import { BartlebyError, EXIT_USAGE } from "./errors.js";

export const tagline = "A copy clerk for your projects.";

export const help = {
	program: tagline,
	version: "Print the version number.",
	help: "Show help for a command.",
	afterError: "(Run bartleby --help to see the commands and options.)",
	preferNot: "Show what would be written, and write nothing.",
	force: "Replace files that already exist without asking.",
	add: {
		description: "Add one part of the Bartleby kit to a project.",
		styles: {
			description:
				"Add bartleby.css: the shared design tokens and base styles.",
			out: "Folder to write to. Defaults to the current folder.",
		},
		readme: {
			description:
				"Add README.md: name, tagline, summary, install, usage, contributing and copyright.",
			name: "The project's name, used as the README's title.",
			tagline: "One line that says what the project does.",
			summary:
				"Two or three sentences: what it does, who it's for and why you made it.",
			author:
				"Who holds the copyright: the name in the copyright notice or license.",
		},
		icon: {
			description:
				"Add the favicon: favicon.svg, favicon.png (32px) and apple-touch-icon.png (180px).",
			initial:
				"The letter on the icon, such as B. Lowercase letters become capitals.",
			accent:
				"An accent name (blue, coral, moss, teal or plum) or a hex color such as 8db872.",
			out: "Folder to write to. Defaults to public/ if there is one, else icons/.",
		},
		changelog: {
			description:
				"Add CHANGELOG.md, in Keep a Changelog format with an Unreleased section.",
		},
		site: {
			description:
				"Add a project page: site/index.md to edit, a GitHub Pages workflow that publishes it, and _site/ in .gitignore.",
			authorWebsite:
				"The author's website, which the byline on the project page links to. A full address, such as https://example.com.",
		},
		github: {
			description:
				"Add .github/: issue templates, a pull request template and dependabot.yml.",
			registries:
				"Where the project is published: npm, pypi, both separated by a comma, or none.",
		},
	},
	draft: {
		description: "Write a draft for you to finish, such as a blog post.",
		post: {
			description:
				"Write a Markdown blog post, marked as a draft, into dead-letter-office/ or the folder you name with --out.",
			title: "The post's title. The file name comes from it.",
			kind: "note, build or essay. Each comes with its own guidance in comments. Defaults to note.",
			descriptionOption:
				"One sentence for search results and link previews, up to 160 characters.",
			tags: "Tags separated by commas, such as css,typescript.",
			date: "The post's date as YYYY-MM-DD. Defaults to today.",
			out: "Folder to write to. Defaults to dead-letter-office.",
		},
	},
	build: {
		description: "Build output from a part you edit, such as the project page.",
		site: {
			description:
				"Build the project page from site/index.md into _site/, with its styles, fonts and favicons. Replaces what's in _site/ without asking.",
		},
	},
	new: {
		description:
			"Make a new project folder with every part: README, changelog, project page, Pages workflow and .github/.",
		path: "The folder to make, such as demo. It must not exist yet, or be empty.",
		license:
			"Add a LICENSE file: MIT or Apache-2.0. Without it, the project has no license and its README says so.",
	},
} as const;

/** How a file Bartleby would replace differs from what it would write. */
export type Change = { added: number; removed: number } | "binary";

/** "adds 3 lines and removes 12", or "changes its contents" for binary files. */
export function describeChange(change: Change): string {
	if (change === "binary") return "changes its contents";
	const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;
	const parts = [];
	if (change.added) parts.push(`adds ${lines(change.added)}`);
	if (change.removed) parts.push(`removes ${lines(change.removed)}`);
	// Only line endings or a final newline differ.
	return parts.join(" and ") || "changes only whitespace at line ends";
}

/** "name", "name and tagline", "name, tagline and summary". */
export function listWords(words: string[]): string {
	if (words.length <= 1) return words.join("");
	return `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

const saving = (saves: string[] | undefined) =>
	saves?.length ? `saves ${listWords(saves)}` : "";

/** One line per planned file. `file` is the path as shown to the reader. */
export const report = {
	dryRun: {
		new: (file: string, saves?: string[]) =>
			`Would write ${file} (${["new", saving(saves)].filter(Boolean).join("; ")})`,
		update: (file: string, saves: string[]) =>
			`Would update ${file} (${saving(saves)})`,
		newAdds: (file: string, line: string) =>
			`Would write ${file} (new; adds ${line})`,
		updateAdds: (file: string, line: string) =>
			`Would update ${file} (adds ${line})`,
		path: "Where should the new project go?",
		pathHint: "demo",
		registries: "Where will it be published?",
		registriesHint: "Pick none if it won't be published",
		replace: (file: string, change: Change) =>
			`Would replace ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Would leave ${file} as it is (no changes)`,
		skipExists: (file: string) =>
			`Would skip ${file} (exists; use --force to replace it)`,
	},
	done: {
		new: (file: string, saves?: string[]) =>
			saves?.length ? `Wrote ${file} (${saving(saves)})` : `Wrote ${file}`,
		update: (file: string, saves: string[]) =>
			`Updated ${file} (${saving(saves)})`,
		newAdds: (file: string, line: string) => `Wrote ${file} (adds ${line})`,
		updateAdds: (file: string, line: string) =>
			`Updated ${file} (adds ${line})`,
		path: "Where should the new project go?",
		pathHint: "demo",
		registries: "Where will it be published?",
		registriesHint: "Pick none if it won't be published",
		replace: (file: string, change: Change) =>
			`Replaced ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Left ${file} as it is (no changes)`,
		skipExists: (file: string) =>
			`Skipped ${file} (exists; use --force to replace it)`,
		skipDeclined: (file: string) => `Skipped ${file} (you chose to keep it)`,
	},
	canceled: "Canceled. Nothing was written.",
	/** After a post is written to dead-letter-office/. */
	draftNext:
		"Next: write the post, then move it into your site and set draft to false to publish it.",
	/** After a post is written to the folder named by --out. */
	draftNextOut: "Next: write the post, then set draft to false to publish it.",
	/** Printed when the global gitignore already covers what .gitignore would hold. */
	gitignoreLeftOut: (file: string) =>
		`Left dead-letter-office/ out of ${file} (your global gitignore already ignores it)`,
	gitignoreWouldLeaveOut: (file: string) =>
		`Would leave dead-letter-office/ out of ${file} (your global gitignore already ignores it)`,
	globalIgnoreTip: (command: string) =>
		`To ignore dead-letter-office/ in every project, add it to your global gitignore:\n  ${command}`,
	/** After add site writes the workflow. */
	pagesNext: [
		"Next, before the page is first published, set Source to GitHub Actions in the repo's Settings, under Pages.",
		"To preview the page, run bartleby build site and open _site/index.html.",
	].join("\n"),
	nextSteps: (commands: string[]) =>
		["Next, start a git repository:", ...commands.map((c) => `  ${c}`)].join(
			"\n",
		),
} as const;

export const questions = {
	name: "What's the project called?",
	tagline: "What's its tagline?",
	taglineHint: "One line that says what it does",
	summary: "What does it do?",
	summaryHint:
		"Two or three sentences: what it does, who it's for and why you made it",
	initial: "Which letter goes on the icon?",
	accent: "Which accent color?",
	customAccent: "A custom hex color",
	customAccentHint: "such as #8db872",
	hex: "What's the hex color?",
	hexHint: "#8db872",
	path: "Where should the new project go?",
	pathHint: "demo",
	registries: "Where will it be published?",
	registriesHint: "Pick none if it won't be published",
	title: "What's the post's title?",
	titleHint: "The file name comes from it",
	kind: "What kind of post is it?",
	kindHints: {
		note: "One idea, 150 to 400 words",
		build: "Something you made, 400 to 1,200 words",
		essay: "One claim, 600 to 1,500 words",
	},
	description: "How would you describe it in one sentence?",
	descriptionHint: "For search results and link previews, up to 160 characters",
	tags: "Which tags does it have?",
	tagsHint: "Separated by commas, or leave it empty for none",
	author: "What name goes in the copyright notice?",
	authorWebsite: "Which website should the byline link to?",
	authorWebsiteHint: "https://example.com",
	replace: (file: string, change: Change) =>
		`${file} already exists. Replacing it ${describeChange(change)}. Replace it?`,
} as const;

/** Problems with an answer, shown under the question while it's asked. */
export const problems = {
	empty: "Type a value, or press Escape to cancel.",
	multiline: "Keep it on one line.",
	notOneLetter: "Type one letter, such as B.",
	notInCharter:
		"Charter doesn't have that letter. Try a letter from the Latin alphabet.",
	notHex: "Type a hex color, such as #8db872.",
	notPath: "Type a folder name, such as demo.",
	noSlug: "Use at least one letter or digit, so the post gets a file name.",
	notWebsite:
		"Type a full address that starts with https://, such as https://example.com.",
} as const;

/** Printed to stderr. Bartleby still writes the files. */
export const warnings = {
	/** `ratio` is rounded down, so 4.46 reads as 4.4 and never as 4.5. */
	lowContrast: (color: string, ratio: number, minimum: number) =>
		`Warning: the letter's contrast with ${color} is ${(Math.floor(ratio * 10) / 10).toFixed(1)}:1, below ${minimum}:1, so it may be hard to read. Pick a lighter --accent for a clearer icon.`,
	/** `length` and `limit` are counts of characters. */
	longDescription: (file: string, length: number, limit: number) =>
		`Warning: the description in ${file} is ${length} characters, over ${limit}, so search results and link previews may cut it off.`,
} as const;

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
	cannotReadConfig: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			reason,
			"Check that you can read that file, then run the command again.",
		),
	missingArgument: (argument: string, example: string) =>
		new BartlebyError(
			`Missing the ${argument}`,
			"Bartleby only asks questions when it runs in a terminal",
			`Pass it after the command, as in ${example}, or run the command in a terminal.`,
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
			"Pass an accent name, or a hex color such as 8db872. In a shell, quote a color that starts with #, as in --accent '#8db872'.",
			EXIT_USAGE,
		),
	badConfigList: (file: string, key: string) =>
		new BartlebyError(
			`Could not read ${key} from ${file}`,
			"it should be a list of text in quotes",
			`Change it to ${key} = ["..."], or delete that line to be asked for it, then run the command again.`,
		),
	/** `known` is "MIT and Apache-2.0"; `choices` is "--license MIT or --license Apache-2.0". */
	unknownLicense: (value: string, known: string, choices: string) =>
		new BartlebyError(
			`Could not use "${value}" as the license`,
			`Bartleby has the text of ${known} only`,
			`Pass ${choices}, or leave it out for no license.`,
			EXIT_USAGE,
		),
	invalidRegistries: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the registries`,
			"Bartleby knows npm and pypi",
			"Pass --registries npm, --registries pypi, --registries npm,pypi or --registries none.",
			EXIT_USAGE,
		),
	badPackageJson: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			`it isn't valid JSON (${reason})`,
			`Fix ${file}, or pass --registries to say where the project is published.`,
		),
	cannotReadFile: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read ${file}`,
			reason,
			"Check that you can read that file, then run the command again.",
		),
	folderNotEmpty: (folder: string) =>
		new BartlebyError(
			`Could not make a new project in ${folder}`,
			"that folder already has files in it",
			`Pick a folder that doesn't exist yet, or run bartleby add in ${folder} to add parts to the project there.`,
		),
	folderIsFile: (folder: string) =>
		new BartlebyError(
			`Could not make a new project in ${folder}`,
			"a file with that name is already there",
			"Pick another folder name.",
		),
	badSavedValue: (file: string, key: string, value: string, expected: string) =>
		new BartlebyError(
			`Could not use ${key} = "${value}" from ${file}`,
			`it should be ${expected}`,
			`Fix that line of ${file}, or delete it to be asked again, then run the command again.`,
		),
	missingValue: (flag: string) =>
		new BartlebyError(
			`Missing a value for ${flag}`,
			"Bartleby only asks questions when it runs in a terminal",
			`Pass ${flag} with a value, or run the command in a terminal.`,
			EXIT_USAGE,
		),
	invalidWebsite: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the author website`,
			"it should be a full web address that starts with https:// or http://",
			`Pass ${flag} with a full address, such as ${flag} https://example.com.`,
			EXIT_USAGE,
		),
	invalidKind: (value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the kind`,
			"Bartleby has guidance for note, build and essay",
			"Pass --kind note, --kind build or --kind essay.",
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
			"it has no letters or digits that can go in a URL",
			"Use a title with at least one Latin letter or digit.",
			EXIT_USAGE,
		),
	pathIsFolder: (file: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			"a folder with that name is already there",
			`Move or rename that folder, or pass --out to write somewhere else.`,
		),
	pathUnderFile: (file: string, parent: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			`${parent} is a file, so it can't hold other files`,
			`Move or rename ${parent}, or pass --out to write somewhere else.`,
		),
	cannotWrite: (file: string, reason: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			reason,
			"Check that you can write to that folder, then run the command again.",
		),
	badVersionFile: (file: string, reason: string) =>
		new BartlebyError(
			`Could not read the version from ${file}`,
			reason,
			`Fix ${file}, then run the command again.`,
		),
	/** `key` is the setting, such as author_website. */
	missingSetting: (file: string, key: string) =>
		new BartlebyError(
			`Could not build the site: ${file} has no ${key}`,
			"bartleby build site reads the page's settings from there, and never asks for them",
			"Run bartleby add site in a terminal to save the settings, or pass them to it as flags, then run bartleby build site again.",
		),
	noSitePage: (file: string) =>
		new BartlebyError(
			`Could not build the site: there's no ${file}`,
			"bartleby build site turns that file into the page",
			"Run bartleby add site to write it, then run bartleby build site again.",
		),
	noSiteTitle: (file: string) =>
		new BartlebyError(
			`Could not build the site: ${file} has no # title`,
			"the page's title comes from a # heading before the first ## heading",
			`Start ${file} with a line such as # Lantern, then run bartleby build site again.`,
		),
	/** A file in site/ has the same name as one build site writes itself. */
	siteFileClash: (file: string, output: string) =>
		new BartlebyError(
			`Could not copy ${file} into the site`,
			`bartleby build site writes its own ${output}`,
			`Rename or remove ${file}, then run bartleby build site again.`,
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
