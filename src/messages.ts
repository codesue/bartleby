// Every message people see. Plain and specific, no jokes; see the voice guide.
import { stringify } from "smol-toml";
import type { FoundLink } from "./commands/build/links.js";
import type { DiffLine } from "./diff.js";
import { BartlebyError, EXIT_USAGE } from "./errors.js";
import type { FileWarning, NamedWarning, WarningName } from "./ignored.js";
import type { SuggestedFlag } from "./inputs.js";
import type { Registry } from "./registries.js";
import { formatVersion, type NextVersion } from "./semver.js";
import { shellQuote } from "./shell.js";
import type { Step } from "./steps.js";

export const tagline = "A copy clerk for your projects.";

/** The longest tagline to suggest, in characters. The social preview has room for a few more. */
export const TAGLINE_LENGTH = 100;

const REPOSITORY = "https://github.com/codesue/bartleby";
const PAGES_GUIDE = `${REPOSITORY}/blob/main/docs/github-pages.md`;
const DOCS_GUIDE = `${REPOSITORY}/blob/main/docs/docs-site.md`;
const PUBLISHING_GUIDE = `${REPOSITORY}/blob/main/docs/publishing.md`;
const LOCKING_GUIDE = `${REPOSITORY}/blob/main/docs/locking-actions.md`;
const SETTINGS_GUIDE = `${REPOSITORY}/blob/main/docs/settings.md`;
const OTHER_HOSTS_GUIDE = `${REPOSITORY}/blob/main/docs/dev/other-hosts.md`;

/**
 * An Examples section for --help: one command per line, with a comment that
 * says what it does, lined up as in the README's Usage.
 */
function examples(rows: [command: string, comment: string][]): string {
	const width = Math.max(...rows.map(([command]) => command.length));
	const lines = rows.map(
		([command, comment]) => `  ${command.padEnd(width)}  # ${comment}`,
	);
	return ["Examples:", ...lines].join("\n");
}

/** In update's help, and after it changes a project. */
const freshCopy =
	"To get fresh copies of Bartleby's files, add them again with --force, as in bartleby add github --force. This discards your edits to them.";

export const help = {
	program: tagline,
	version: "Print the version number.",
	help: "Show help for a command.",
	afterError: "(Run bartleby --help to see the commands and options.)",
	dryRun: "Show what would be written, and write nothing.",
	force: "Replace files that already exist without asking.",
	noInput:
		"Never ask questions, even in a terminal. A missing value is an error that names its flag.",
	/** After an error in a command, such as bartleby new. */
	afterCommandError: (command: string) =>
		`(Run ${command} --help to see how to use it.)`,
	/** At the end of the help for init, update, add, and each command under add. */
	commitFirst:
		"Commit your work first, so you can undo any changes Bartleby makes.",
	/** Headings for what's listed under add, build, preview, and draft. */
	addHeading: "What you can add:",
	buildHeading: "What you can build:",
	previewHeading: "What you can preview:",
	formatsHeading: "Formats:",
	templatesHeading: "Templates:",
	/** Each command's line in bartleby --help. The command's own help says more. */
	summaries: {
		new: "Start a new project in its own directory.",
		init: "Add Bartleby to a project you already have.",
		add: "Add one thing, such as a README or favicons.",
		build: "Build the project page and docs into _site/.",
		preview: "Serve the site in _site/ locally.",
		draft: "Draft a blog post, microblog post, or newsletter.",
		release: "Set a new version and print the release steps.",
		retire: "Mark a project as retired.",
		check: "Check a project for problems. Changes nothing.",
		update: "Update a project to this version of Bartleby.",
	},
	/** At the end of bartleby --help. */
	support: [
		"Run bartleby <command> --help to see a command's options.",
		`Source and docs: ${REPOSITORY}`,
		`Report a bug or share an idea: ${REPOSITORY}/issues`,
	].join("\n"),
	/** Example commands, each with a comment that says what it does. */
	examples: {
		program: examples([
			["bartleby new lantern", "a new project in lantern/"],
			["bartleby init", "add Bartleby to the project you're in"],
			[
				"bartleby add icon --initial L --accent moss",
				"favicons for the project you're in",
			],
			["bartleby draft post note", "a blog post in .bartleby/drafts/"],
			["bartleby release 0.1.0", "set the version and write release notes"],
			["bartleby new lantern --dry-run", "show what it would write"],
		]),
		new: examples([
			["bartleby new lantern", "asks for anything you leave out"],
			["bartleby new lantern --license MIT", "with an MIT LICENSE file"],
			["bartleby new lantern --dry-run", "show what it would write"],
		]),
		init: examples([
			["bartleby init", "asks what to add"],
			["bartleby init --add changelog,github", "add only these"],
			["bartleby init --add site,docs", "a project page and docs"],
			["bartleby init --dry-run", "show what it would write"],
		]),
		icon: examples([
			["bartleby add icon", "from bartleby.toml"],
			[
				"bartleby add icon --initial L --accent moss",
				"an L on the moss accent",
			],
			[
				"bartleby add icon --initial L --accent '#e0b84c'",
				"a custom color, quoted",
			],
			["bartleby add icon --out static", "into static/"],
		]),
		post: examples([
			["bartleby draft post note", "asks for the title"],
			["bartleby draft post essay --out ~/blog/posts", "into your blog"],
			["bartleby draft post release --release-version 0.1.0", "about 0.1.0"],
		]),
		microblog: examples([
			['bartleby draft microblog note --subject "Fonts"', "about fonts"],
			[
				"bartleby draft microblog release --release-version 0.1.0",
				"about 0.1.0",
			],
		]),
		newsletter: examples([
			['bartleby draft newsletter note --subject "Fonts"', "about fonts"],
			[
				"bartleby draft newsletter release --release-version 0.1.0",
				"about 0.1.0",
			],
		]),
		retire: examples([
			["bartleby retire", "asks for anything it can't find"],
			["bartleby retire --alternative Tangerine", "recommend another project"],
			["bartleby retire --dry-run", "show what it would change"],
		]),
		release: examples([
			["bartleby release", "offers the likely next versions"],
			["bartleby release 0.1.0-rc.0", "a release candidate, to test first"],
			["bartleby release 0.1.0 --dry-run", "show what it would change"],
		]),
	},
	add: {
		description:
			"Add a README, favicons, a changelog, or other files to a project.",
		styles: {
			description:
				"Add the shared styles: bartleby.css for the design tokens and base styles, fonts.css for the web fonts, and copy-buttons.js for a Copy button on each block of code.",
			out: "Directory to write to, saved as styles_directory in bartleby.toml. Defaults to the saved directory, then public/ if there is one, then styles/.",
		},
		readme: {
			description:
				"Add README.md: name, tagline, summary, install, usage, contributing, and copyright.",
			name: "The project's name as people see it, such as Bartleby. It's the README's title.",
			tagline: `One line that says what the project does, up to ${TAGLINE_LENGTH} characters.`,
			summary:
				"Two or three sentences: what it does, who it's for, and why you made it.",
			author:
				"Who holds the copyright: the name in the copyright notice or license.",
		},
		icon: {
			description:
				"Add the favicon: favicon.svg, favicon.png (32px), and apple-touch-icon.png (180px).",
			initial:
				"The letter on the icon, such as B. Lowercase letters become capitals.",
			accent:
				"An accent name (blue, coral, moss, teal, or plum) or a hex color such as 8db872.",
			out: "Directory to write to, saved as icons_directory in bartleby.toml. Defaults to the saved directory, then public/ if there is one, then icons/.",
		},
		changelog: {
			description:
				"Add CHANGELOG.md, in Keep a Changelog format with an Unreleased section, and RELEASING.md, a release checklist.",
			name: "The project's name as people see it, such as Bartleby. Both files use it.",
		},
		site: {
			description:
				"Add a project page: site/index.md to edit, a GitHub Pages workflow that publishes it, and _site/ in .gitignore. If you deleted the workflow because the site is on another host, Bartleby leaves it out.",
			authorWebsite:
				"The author's website, which the byline on the project page links to. A full address, such as https://example.com.",
			repository:
				"The project's repository, such as https://github.com/you/project. The version on the page links to its release there, and the gh commands Bartleby prints use it.",
			siteUrl:
				"The site's address, such as https://you.github.io/project/, not the author's website. Shared links to the page and its social preview use it.",
		},
		docs: {
			description:
				"Add a docs site: docs/index.md to edit, and docs_directory in bartleby.toml. If the project has no project page, Bartleby adds that too, and asks what add site asks.",
		},
		github: {
			description:
				"Add .github/: issue templates, a pull request template, dependabot.yml, and a workflow that publishes to the registries when you push a version tag. Prints the gh commands that create the repository, or set its description, website, and topics, and never runs them.",
			repository:
				"The project's repository, such as https://github.com/you/project. The gh commands Bartleby prints use it.",
			topics:
				'The GitHub repository\'s topics, separated by commas, such as css,fonts. Pass "" for no topics.',
			registries:
				"Where the project is published: npm, pypi, both separated by a comma, or none.",
			registriesDetected:
				"Where the project is published: npm, pypi, both separated by a comma, or none. Without it, Bartleby uses the saved registries, or detects them from package.json and pyproject.toml.",
		},
	},
	draft: {
		description:
			"Write a draft for you to finish: a blog post, a microblog post, or a newsletter.",
		post: {
			description:
				"Write a Markdown blog post, marked as a draft, into .bartleby/drafts/ or the directory you name with --out. Pick a template.",
		},
		microblog: {
			description:
				"Write a plain-text post for Mastodon and Bluesky into .bartleby/drafts/. Pick a template.",
		},
		newsletter: {
			description:
				"Write a Markdown newsletter post into .bartleby/drafts/. Pick a template.",
		},
		/** Each template's help, in each format it comes in. */
		templates: {
			note: {
				post: "A note: one idea, 150 to 400 words.",
				microblog: "A post about a subject you give.",
				newsletter: "A newsletter about a subject you give.",
			},
			build: {
				post: "A build: something you made, 400 to 1,200 words.",
			},
			essay: {
				post: "An essay: one claim, 600 to 1,500 words.",
			},
			release: {
				post: "A post about a release, with what changed from CHANGELOG.md.",
				microblog:
					"A post about a release: what changed, from CHANGELOG.md, and a link to its notes.",
				newsletter:
					"A newsletter about a release, with what changed from CHANGELOG.md.",
			},
			farewell: {
				post: "A post about retiring the project, with its releases from CHANGELOG.md.",
				microblog:
					"A post saying the project is retired, with a link to its repository.",
				newsletter:
					"A newsletter saying the project is retired, with its releases from CHANGELOG.md.",
			},
		},
		title: "The post's title. The file name comes from it.",
		descriptionOption:
			"One sentence for search results and link previews, up to 160 characters.",
		tags: 'Tags separated by commas, such as css,typescript. Pass "" for no tags.',
		date: "The post's date as YYYY-MM-DD. Defaults to today.",
		out: "Directory to write to, instead of .bartleby/drafts/.",
		subject: "What it's about. The file name comes from it.",
		releaseVersion:
			"The release it's about, such as 0.1.0. What changed comes from its section in CHANGELOG.md.",
		name: "The project's name as people see it, such as Bartleby.",
		repository:
			"The project's repository, such as https://github.com/you/project.",
	},
	build: {
		description: "Build output from files you edit, such as the project page.",
		site: {
			description:
				"Build the project page from site/index.md into _site/, with its styles, fonts, favicons, and Copy buttons, and a page for addresses that don't exist. If the project has docs, builds those too. Replaces its own files in _site/ without asking, and lists any others it finds there.",
		},
	},
	preview: {
		description:
			"See how something looks before you publish it, such as the site in _site/.",
		site: {
			description:
				"Serve the site in _site/ locally, and print a link to it. Build it first with bartleby build site.",
			host: "Let other devices on your network, such as a phone, open the site too.",
		},
	},
	release: {
		description:
			"Set a new version in the version files. A release also gets its own section in CHANGELOG.md, with everything that was under Unreleased. Releases and release candidates get release notes in .bartleby/drafts/. Prints the git, GitHub, and publish commands to run, and never runs them.",
		version: "The new version, such as 0.1.0, 0.1.0-rc.0, or 0.2.0-dev.0.",
		installGlobally:
			"Say npm install -g in the release notes, for an npm package with a command. Saved as install_globally in bartleby.toml. Without it, Bartleby uses the saved setting, or else npm install.",
	},
	retire: {
		description:
			"Mark a project as retired: add a notice to README.md and site/index.md, and a Retired section to CHANGELOG.md. Prints the commands that publish the page and archive the repository, and never runs them.",
		name: "The project's name as people see it, such as Bartleby. The notice uses it.",
		date: "The day you stopped working on it, as YYYY-MM-DD. Defaults to today.",
		finalRelease:
			"The final release, such as 0.4.1, or none. Defaults to the newest release in CHANGELOG.md.",
		repository:
			"The project's repository, such as https://github.com/you/project. The notice links to it.",
		alternative:
			"A project to recommend instead. The notice ends with a sentence that names it.",
		alternativeUrl:
			"The address of the --alternative project, which the notice links to.",
	},
	check: {
		description: [
			"Check a project for problems that would stop a release or the project page, such as a missing setting or a broken link. Also lists sections you haven't written yet, values that don't match between the project's own files, and differences from the version of Bartleby you're running. Changes nothing.",
			"Fix the problems, and keep any difference you meant. To stop listing one, add the name at its end to ignored_warnings in bartleby.toml. check exits with 1 only if it finds a problem, so you can run it in CI.",
		].join("\n\n"),
	},
	update: {
		description:
			"Update a project to the version of Bartleby you're running. Asks before replacing a file, and never changes README.md, CHANGELOG.md, site/index.md, or LICENSE.",
		freshCopy,
	},
	init: {
		description:
			"Add Bartleby to a project you already have. Asks what to add, and offers answers from files such as package.json. Asks before replacing a file.",
		add: "What to add: readme, changelog, github, site, docs, or several separated by commas. If you add docs and the project has no project page, Bartleby adds that too.",
		license:
			"Add a LICENSE file: MIT or Apache-2.0. Without it, Bartleby uses the license file the project has.",
	},
	new: {
		description:
			"Make a new project directory with a README, changelog, project page, docs, Pages workflow, and .github/. The project starts at version 0.1.0-dev.0.",
		path: "The directory to make, such as demo. It must be empty or not exist yet.",
		license:
			"Add a LICENSE file: MIT or Apache-2.0. Without it, the project has no license, and its README says so and turns away pull requests.",
	},
} as const;

/** How a file Bartleby would replace differs from what it would write. */
export type Change = { added: number; removed: number } | "binary";

/** "adds 3 lines and removes 12", or "changes its contents" for binary files. */
function describeChange(change: Change): string {
	if (change === "binary") return "changes its contents";
	const lines = (n: number) => `${n} ${n === 1 ? "line" : "lines"}`;
	const parts = [];
	if (change.added) parts.push(`adds ${lines(change.added)}`);
	if (change.removed) parts.push(`removes ${lines(change.removed)}`);
	// Only line endings or a final newline differ.
	return parts.join(" and ") || "changes only whitespace at line ends";
}

/** "name", "name and tagline", "name, tagline, and summary", or with "or". */
export function listWords(
	words: string[],
	joiner: "and" | "or" = "and",
): string {
	if (words.length <= 1) return words.join("");
	if (words.length === 2) return `${words[0]} ${joiner} ${words[1]}`;
	return `${words.slice(0, -1).join(", ")}, ${joiner} ${words.at(-1)}`;
}

const saving = (saves: string[] | undefined) =>
	saves?.length ? `saves ${listWords(saves)}` : "";

const DIFF_MARKS = { kept: " ", removed: "-", added: "+" };

/** A changed or unchanged line, marked and indented, such as "  + ## Usage". */
const diffLine = ({ kind, text }: DiffLine) =>
	`  ${DIFF_MARKS[kind]} ${text}`.trimEnd();

/** `ratio` is rounded down, so 4.46 reads as 4.4 and never as 4.5. */
const contrastProblem = (color: string, ratio: number, minimum: number) =>
	`the letter's contrast with ${color} is ${(Math.floor(ratio * 10) / 10).toFixed(1)}:1, below ${minimum}:1, so it may be hard to read`;

/** What to expect when a printed git cherry-pick conflicts in `files`, which the git restore after it resolves. */
const restoreResolves = (files: string[]) =>
	`If git reports a conflict in ${listWords(files, "or")}, the git restore command resolves it.`;

/** Each link on a line of its own, such as "  docs/feeds.md, line 7: setup.md#mac". */
const linkLines = (links: FoundLink[]) =>
	links.map(({ file, line, url }) => `  ${file}, line ${line}: ${url}`);

/** What comes after the line about a page that isn't on the site. Nothing if it has no links to it. */
const linksToIt = (links: FoundLink[]) => {
	if (links.length === 0) return "";
	const intro =
		links.length === 1 ? "This link to it goes" : "These links to it go";
	const lines = linkLines(links).map((line) => `  ${line}`);
	return ["", `  ${intro} to the repository instead:`, ...lines].join("\n");
};

/**
 * A warning that a project can ignore, with its name at the end of the first
 * line, as in "... [low-contrast]".
 */
export function withName({ name, text }: NamedWarning): string {
	const [first, ...rest] = text.split("\n");
	return [`${first} [${name}]`, ...rest].join("\n");
}

/** How many warnings a command left out, because bartleby.toml says to ignore them. */
export function ignoredCount(counts: [name: WarningName, count: number][]) {
	const total = counts.reduce((sum, [, count]) => sum + count, 0);
	const lead = `Ignored ${total} ${total === 1 ? "warning" : "warnings"}`;
	const [first, ...rest] = counts;
	if (first && rest.length === 0) return `${lead}: ${first[0]}`;
	return `${lead}: ${counts.map(([name, count]) => `${count} ${name}`).join(", ")}`;
}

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
		updateEdit: (file: string, edit: string) =>
			`Would update ${file} (${edit})`,
		replace: (file: string, change: Change) =>
			`Would replace ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Would leave ${file} as it is (no changes)`,
		/** add site and init, when someone deleted the Pages workflow. */
		leftOutWorkflow: (file: string) =>
			`Would leave out ${file} (this project has a page without it)`,
		/** A page in the docs directory that isn't under Contents in `index`, the docs' index.md, and the links to it. */
		notListed: (file: string, index: string, links: FoundLink[]) =>
			`Would leave out ${file} (it isn't under Contents in ${index})${linksToIt(links)}`,
		skipExists: (file: string) =>
			`Would skip ${file} (exists; use --force to replace it)`,
		/** In a terminal, where the real run would ask before replacing the file. */
		ask: (file: string, change: Change) =>
			`Would ask before replacing ${file} (${describeChange(change)})`,
		/** A workflow that runs a version such as 0.2.0, or a tag such as latest. */
		noRange: (file: string, runs: string, range: string) =>
			`Would leave ${file} as it is (it runs Bartleby ${runs}, not a range such as ${range})`,
		/** pyproject.toml declares dynamic = ["version"]. */
		versionFromTag: (tag: string) =>
			`Would leave pyproject.toml as it is (its version comes from the git tag ${tag})`,
		/** Neither --install-globally nor install_globally says how to install the npm package `name`. */
		assumesNotGlobal: (name: string) =>
			`The release notes would say to install ${name} with npm install. If people should install it globally, pass --install-globally.`,
	},
	done: {
		new: (file: string, saves?: string[]) =>
			saves?.length ? `Wrote ${file} (${saving(saves)})` : `Wrote ${file}`,
		update: (file: string, saves: string[]) =>
			`Updated ${file} (${saving(saves)})`,
		newAdds: (file: string, line: string) => `Wrote ${file} (adds ${line})`,
		updateAdds: (file: string, line: string) =>
			`Updated ${file} (adds ${line})`,
		updateEdit: (file: string, edit: string) => `Updated ${file} (${edit})`,
		replace: (file: string, change: Change) =>
			`Replaced ${file} (${describeChange(change)})`,
		unchanged: (file: string) => `Left ${file} as it is (no changes)`,
		/** add site and init, when someone deleted the Pages workflow. */
		leftOutWorkflow: (file: string) =>
			`Left out ${file} (this project has a page without it)`,
		notListed: (file: string, index: string, links: FoundLink[]) =>
			`Left out ${file} (it isn't under Contents in ${index})${linksToIt(links)}`,
		skipExists: (file: string) =>
			`Skipped ${file} (exists; use --force to replace it)`,
		skipDeclined: (file: string) => `Skipped ${file} (you chose to keep it)`,
		noRange: (file: string, runs: string, range: string) =>
			`Left ${file} as it is (it runs Bartleby ${runs}, not a range such as ${range})`,
		versionFromTag: (tag: string) =>
			`Left pyproject.toml as it is (its version comes from the git tag ${tag})`,
		/** The release can't run again, so this says what to change by hand. */
		assumesNotGlobal: (name: string) =>
			`The release notes say to install ${name} with npm install. If people should install it globally, set install_globally = true in bartleby.toml, and add -g to the command in the release notes.`,
	},
	/** After you ask to see the changes, before the question comes again. */
	changedLines: (file: string, groups: DiffLine[][]) =>
		[
			`Replacing ${file} removes the lines marked - and adds the lines marked +:`,
			groups.map((lines) => lines.map(diffLine).join("\n")).join("\n  ...\n"),
		].join("\n"),
	canceled: "Canceled. Nothing was written.",
	/** After a post is written to .bartleby/drafts/. */
	draftNext:
		"Next, write the post, then move it into your site and set draft to false to publish it.",
	/** After a post is written to the directory named by --out. */
	draftNextOut: "Next, write the post, then set draft to false to publish it.",
	/** After a command writes a workflow, in a project with no lockfile for its actions. */
	lockActions: (): Step => ({
		text: "After you commit the workflows, lock each action in them to an exact version:",
		commands: [
			"gh extension install github/gh-actions-lock",
			"gh actions-lock",
			"git add .github/workflows",
			'git commit -m "chore: lock the actions"',
		],
		more: {
			text: "To learn more about locking actions:",
			link: LOCKING_GUIDE,
		},
	}),
	/** After a command writes an action that the project's lockfile doesn't have. */
	updateLockfile: (): Step => ({
		text: ".github/workflows/actions.lock is missing actions that the workflows use. Update it, then commit it with the workflows:",
		commands: ["gh actions-lock"],
	}),
	/** When the site may not be on GitHub Pages, before the step that locks the workflow's actions. */
	otherHost: (workflow: string): Step => ({
		text: `If the site won't be on GitHub Pages, delete ${workflow}. To publish the site on another host:`,
		link: OTHER_HOSTS_GUIDE,
	}),
	/** When the site's address changes, and it isn't on github.io. */
	setDomain: (domain: string): Step => ({
		text: `If the site is still on GitHub Pages, open Pages in the repository's Settings and set Custom domain to ${domain}. Do this before you change the domain's DNS records. To use the gh CLI instead:`,
		link: `${PAGES_GUIDE}#optional-use-your-own-domain`,
	}),
	movedHost: (workflow: string): Step => ({
		text: `If the site is moving to another host, delete ${workflow}. To publish the site there:`,
		link: OTHER_HOSTS_GUIDE,
	}),
	/** After movedHost, in a project whose lockfile lists the workflow. */
	unlockWorkflow: (lockfile: string): Step => ({
		text: `Then remove the workflow from ${lockfile}:`,
		commands: ["gh actions-lock"],
	}),
	/** After add site or init leaves out a deleted workflow. `address` is the project's on github.io. */
	restoreWorkflow: (address: string): Step => ({
		text: "To publish the site with GitHub Pages instead, run this command. If it asks about site/index.md, pick No to keep yours:",
		commands: [`bartleby add site --site-url ${address}`],
	}),
	/**
	 * After add docs, add site, init, or new writes the Pages workflow.
	 * `onPages` is true for a github.io address. Any other may be on another
	 * host. `domain` is the one to set for this repository, if it needs one.
	 */
	pagesNext: (onPages: boolean, domain?: string): Step => ({
		text: [
			onPages
				? "Before you publish the page, change these in the repository's Settings:"
				: "If the site will be on GitHub Pages, change these in the repository's Settings before you publish it:",
			`  Under Pages, set Source to GitHub Actions.${domain ? ` Then set Custom domain to ${domain}, before you change the domain's DNS records.` : ""}`,
			"  Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.",
			"  In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.",
		].join("\n"),
		more: {
			text: "To change them with the gh CLI instead:",
			link: PAGES_GUIDE,
		},
	}),
	/** After new, for a project on npm. Bartleby writes no package.json, and `version` is the one it saved in bartleby.toml. */
	packageNext: (version: string): Step => ({
		text: "Before the first release, make a package.json with the same version as bartleby.toml, and commit it with package-lock.json. The publish workflow needs both:",
		commands: [
			`npm init --init-version ${version}`,
			"npm install --package-lock-only",
			"git add package.json package-lock.json",
			'git commit -m "chore: add package.json"',
		],
	}),
	/**
	 * After add github, init, or new writes the publish workflow. PyPI can trust
	 * a workflow before the project is there, and npm can't.
	 */
	publishNext: (registries: Registry[]): Step => {
		let text =
			"Before the first release, set up trusted publishing and approval:";
		if (registries.includes("npm"))
			text =
				"npm can't trust a workflow until the package exists, so publish the first version by hand. Then set up trusted publishing and approval:";
		if (registries.includes("npm") && registries.includes("pypi"))
			text =
				"Before the first release, set up trusted publishing and approval for PyPI. For npm, publish the first version by hand, then do the same:";
		return { text, link: PUBLISHING_GUIDE };
	},
	/** After a command writes the page, or update changes a project that has one. */
	previewPage: {
		text: "To preview the page locally, run:",
		commands: ["bartleby build site", "bartleby preview site"],
	},
	/**
	 * After add docs, init, or new writes `file`, the first page. `isFirst` is
	 * true when no other step comes before this one.
	 */
	docsNext: (file: string, name: string, isFirst: boolean): Step => ({
		text: `${isFirst ? "Next" : "Before you publish the docs"}, write the first page in ${file}. Describe how to install ${name} and try it, then list your other pages under Contents.`,
		more: { text: "To learn more about writing docs:", link: DOCS_GUIDE },
	}),
	/** After add docs, init, or new. `address` leads from site/ to the first page. */
	linkDocs: (address: string): Step => ({
		text: `To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:\n  ## Docs\n\n  - [Getting started](${address}): Install it and try it.`,
	}),
	previewDocs: {
		text: "To preview the page and docs locally, run:",
		commands: ["bartleby build site", "bartleby preview site"],
	},
	freshCopy: { text: freshCopy },
	/**
	 * While preview site runs. `url` is the local address of what's in
	 * `directory`. `networkUrls` are its addresses for other devices, with --host.
	 */
	preview: (
		directory: string,
		url: string,
		docs: boolean,
		networkUrls?: string[],
	) => {
		const rows = (address: string) =>
			docs
				? [`  Project page: ${address}`, `  Docs:         ${address}docs/`]
				: [`  ${address}`];
		const network: string[] = [];
		if (networkUrls?.length === 0)
			network.push(
				"This computer isn't on a network, so other devices can't open the site.",
				"",
			);
		else if (networkUrls)
			network.push(
				"From another device on your network, open:",
				"",
				...networkUrls.flatMap((address) => [...rows(address), ""]),
			);
		return [
			`To see the site in ${directory}, open:`,
			"",
			...rows(url),
			"",
			...network,
			"Press Ctrl+C to stop the server.",
		].join("\n");
	},
	/** After init, in a project that keeps files of its own. */
	checkNext: {
		text: "To see how this project differs from Bartleby, run:",
		commands: ["bartleby check"],
	},
	/** When you pick the docs in init, and not the project page they need. */
	docsAddPage:
		"The docs need a project page, and this project has none, so Bartleby adds that too.",
	/** When nothing is ticked in init. */
	nothingChosen: "You didn't choose anything to add, so nothing was written.",
	/** When you choose to add a license file before running init. */
	licenseFirst:
		"Nothing was written. Add a license file, then run bartleby init again.",
	/** When you choose to release what's under Unreleased before retiring a project. */
	releaseFirst:
		"Nothing was written. Run bartleby release, then run bartleby retire again.",
	/** After update. `since` is the version the project was on, if its Pages workflow says. */
	updateNext: (since: string | undefined): Step => ({
		text: `Next, check what changed in Bartleby${since ? ` since ${since}` : ""}, in case something needs your input:`,
		link: `${REPOSITORY}/blob/main/CHANGELOG.md`,
	}),
	/** After release. `notes` is the release notes file, if it wrote one. */
	releaseNext: (notes: string | undefined, commands: string[]): Step => ({
		text: notes ? `Next, check ${notes}, then run:` : "Next, run:",
		commands,
	}),
	/**
	 * After a release, how to bring its changelog section into main. One of
	 * `commands` restores `versionFiles`, whose versions often conflict.
	 */
	bringIntoMain: (commands: string[], versionFiles: string[]): Step[] => {
		const steps: Step[] = [
			{
				text: "Then bring the release into main. Before you commit, check CHANGELOG.md, even without a conflict, and keep main's new entries under Unreleased:",
				commands,
			},
		];
		if (versionFiles.length > 0)
			steps.push({ text: restoreResolves(versionFiles) });
		return steps;
	},
	/** A workflow publishes the release when the tag is pushed. `byHand` publishes without it. */
	ciPublishes: (
		workflow: string,
		registry: string,
		byHand: string[],
	): Step => ({
		text: `Pushing the tag starts ${workflow}, which publishes the release to ${registry}. If the run waits for approval, approve it in the repository's Actions tab.`,
		more: {
			text: "To publish it by hand instead, run:",
			commands: byHand,
		},
	}),
	/** A workflow stages the release on npm, where it waits for approval. */
	ciStages: (workflow: string, approve: string[], byHand: string[]): Step => ({
		text: `Pushing the tag starts ${workflow}, which stages the release on npm. Then approve it:`,
		commands: approve,
		more: {
			text: "To publish it by hand instead, stage it, then approve it the same way:",
			commands: byHand,
		},
	}),
	/**
	 * A workflow stages releases on npm, and git has no earlier release. Bartleby
	 * can't see whether the package is on npm, so there's a step for each case.
	 */
	ciFirstVersion: (
		workflow: string,
		byHand: string[],
		approve: string[],
	): Step[] => [
		{
			text: `Pushing the tag starts ${workflow}. npm can't trust a workflow until the package exists, so for a new package, the npm job fails this once.`,
		},
		{
			text: "If the package isn't on npm yet, publish the first version by hand:",
			commands: byHand,
		},
		{
			text: "If the package is on npm and trusts the workflow, approve the staged release:",
			commands: approve,
		},
	],
	/** Last, after ciFirstVersion. */
	trustNext: {
		text: "If npm doesn't trust the workflow yet, set up trusted publishing and approval before the next release:",
		link: PUBLISHING_GUIDE,
	},
	/** After a workflow publishes the release. `command` creates the GitHub release. */
	githubRelease: (command: string): Step => ({
		text: "After it's published, create the GitHub release:",
		commands: [command],
	}),
	/** After release or retire saves its steps in `file`. */
	stepsSaved: (file: string): Step => ({
		text: `These steps are also in ${file}, in case you want to finish later.`,
	}),
	/** What release and retire do to the steps left from an earlier run. */
	replacesSteps: "replaces the steps from an earlier run",
	/** What release does to a version file. In bartleby.toml, it can also save settings. */
	setsVersion: (version: string, saves: string[] = []) => {
		const sets = `sets version to ${version}`;
		if (saves.length === 0) return sets;
		return `${sets} and saves ${listWords(saves)}`;
	},
	/** What release does to CHANGELOG.md. */
	movesUnreleased: (version: string) => `moves Unreleased under ${version}`,
	/** What update does to the Pages workflow. `range` is such as ^0.3.0. */
	setsRange: (range: string) => `runs Bartleby ${range}`,
	/** What retire does to README.md and site/index.md, and to CHANGELOG.md. */
	addsNotice: "adds the retirement notice",
	addsRetired: "adds a Retired section",
	/** The message npm shows when someone installs a retired package. */
	npmDeprecation: (name: string, release: string) =>
		`${name} is retired. Its final release is ${release}.`,
	/**
	 * After retire. `page.run` runs the Pages workflow, or is undefined for a
	 * site on another host. When there's a release branch, `page.from` names it
	 * and its release, with the commands that put the notice there, and
	 * `settings`, a file that can conflict and that one of them restores.
	 * `pypi` is the project's settings page.
	 */
	retireNext: (retired: {
		commit: string[];
		page?: {
			run?: string;
			from?: {
				branch: string;
				release: string;
				settings: string;
				commands: string[];
			};
		};
		npm?: string;
		pypi?: string;
		archive: string;
		drafts: string[];
	}): Step[] => {
		const { commit, page, npm, pypi, archive, drafts } = retired;
		const steps: Step[] = [
			{
				text: "Next, commit the notice on main and push it:",
				commands: commit,
			},
		];
		if (page) {
			const { run, from } = page;
			if (from) {
				const { branch, release, settings, commands } = from;
				steps.push({
					text: run
						? `Then publish the page from ${branch}, so its footer keeps ${release}:`
						: `Then put the notice on ${branch}, so the page's footer keeps ${release}:`,
					commands: run ? [...commands, run] : commands,
				});
				steps.push({ text: restoreResolves([settings]) });
			} else if (run) {
				steps.push({ text: "Then publish the page:", commands: [run] });
			}
			if (!run)
				steps.push({
					text: "Then publish the page on the site's host. If you upload the site yourself, build it first:",
					commands: ["bartleby build site"],
				});
		}
		if (npm)
			steps.push({
				text: "Deprecate every version on npm, so npm warns anyone who installs it:",
				commands: [npm],
			});
		if (pypi)
			steps.push({
				text: "Archive the project on PyPI, in its settings:",
				link: pypi,
			});
		steps.push(
			{
				text: page
					? "When the page shows the notice, archive the repository so that it becomes read-only:"
					: "Then archive the repository so that it becomes read-only:",
				commands: [archive],
			},
			{ text: "To announce it, run:", commands: drafts },
		);
		return steps;
	},
	microblogNext: "Next, finish the post, then post it yourself.",
	newsletterNext: "Next, finish the newsletter, then send it yourself.",
	/**
	 * After new. `starts` is true unless the directory is a git repository
	 * already, and `pushes` is true when that repository has a remote.
	 */
	firstCommit: (
		{ starts, pushes }: { starts: boolean; pushes: boolean },
		commands: string[],
	): Step => {
		let text = "Next, commit the new files:";
		if (starts) text = "Next, start a git repository and commit the new files:";
		if (pushes) text = "Next, commit the new files and push them:";
		return { text, commands };
	},
	/**
	 * For a project that isn't in a git repository, before createRepository. You
	 * commit your own work, because git add . could add files that git should ignore.
	 */
	startRepository: {
		text: "Next, start a git repository:",
		commands: ["git init -b main"],
	},
	/**
	 * For a project with no origin remote. `before` is what's left to do in
	 * git first: nothing after new, which prints its own git commands, or
	 * "init and commit" when startRepository comes before this.
	 * `connect` replaces the first of `commands` for a repository that exists.
	 */
	createRepository: (
		before: "nothing" | "commit" | "init and commit",
		commands: string[],
		connect: string[],
	): Step => {
		let lead = "Then create";
		if (before === "commit") lead = "Next, commit your work. Then create";
		if (before === "init and commit") lead = "Commit your work. Then create";
		return {
			text: `${lead} the repository on GitHub with the gh CLI, and push to it. To make it public, use --public instead of --private:`,
			commands,
			more: {
				text: "If the repository is on GitHub already, run these instead of gh repo create:",
				commands: connect,
			},
		};
	},
	/** For a project with an origin remote. `sets` is what the command sets, such as description and topics. */
	describeRepository: (
		lead: "Next" | "Then",
		sets: string[],
		command: string,
	): Step => ({
		text: `${lead === "Next" ? "Next," : "Then"} set the repository's ${listWords(sets)} on GitHub with the gh CLI:`,
		commands: [command],
	}),
} as const;

export const questions = {
	name: "What's the project called?",
	tagline: "What's its tagline?",
	taglineHint: `One line that says what it does, up to ${TAGLINE_LENGTH} characters`,
	summary: "What does it do?",
	summaryHint:
		"Two or three sentences: what it does, who it's for, and why you made it",
	add: "What do you want to add?",
	addChoices: {
		readme: { label: "README", hint: "README.md" },
		changelog: { label: "Changelog", hint: "CHANGELOG.md and RELEASING.md" },
		github: {
			label: "GitHub files",
			hint: "Issue and pull request templates, dependabot.yml, and a publish workflow",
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
		`${file} says the license is ${name}, but there's no license file. Add one?`,
	licenseChoices: {
		no: "No, this project has no license",
		yes: (title: string) => `Yes, add LICENSE with the ${title}`,
	},
	/** For a license Bartleby doesn't have the text of, such as GPL-3.0-only. */
	noLicenseFile: (file: string, name: string) =>
		`${file} says the license is ${name}, but there's no license file, so Bartleby's files will say this project has no license. Continue?`,
	noLicenseFileChoices: {
		no: "No, I'll add a license file first",
		yes: "Yes, this project has no license",
	},
	initial: "Which letter goes on the icon?",
	accent: "Which accent color?",
	customAccent: "A custom hex color",
	customAccentHint: "Such as #8db872",
	lowContrast: (color: string, ratio: number, minimum: number) =>
		`With this accent, ${contrastProblem(color, ratio, minimum)}. Use it anyway?`,
	lowContrastChoices: { no: "No, pick another accent", yes: "Yes" },
	hex: "What's the hex color?",
	hexHint: "#8db872",
	path: "Where should the new project go?",
	pathHint: "demo",
	registries: "Where will it be published?",
	topics: "Which topics describe it on GitHub?",
	topicsHint: "Separated by commas, or leave it empty for none",
	title: "What's the post's title?",
	titleHint: "The file name comes from it",
	description: "How would you describe it in one sentence?",
	descriptionHint: "For search results and link previews, up to 160 characters",
	tags: "Which tags does it have?",
	tagsHint: "Separated by commas, or leave it empty for none",
	author: "What name goes in the copyright notice?",
	authorWebsite: "Which website should the byline link to?",
	authorWebsiteHint: "https://example.com",
	siteUrl: "What's the site's address?",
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
	repository: "What's the project's repository?",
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

/** What GitHub accepts as a topic. */
const topicRule =
	"Use up to 50 characters: the letters a to z, numbers, and hyphens, but no hyphen at the start.";

/** Problems with an answer, shown under the question while it's asked. */
export const problems = {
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

/** What to do about a tagline that's too long for the social preview. */
export const taglineFixes = {
	/** In a dry run, before anything is written. */
	dryRun: `Use one with ${TAGLINE_LENGTH} characters or fewer.`,
	/** After a command that saves the tagline in `file`. The README may have it too. */
	setting: (file: string) =>
		`Shorten it to ${TAGLINE_LENGTH} characters or fewer in ${file}, and anywhere else you use it.`,
	/** After build site, which takes the tagline from `file`. */
	rebuild: (file: string) =>
		`Shorten it to ${TAGLINE_LENGTH} characters or fewer in ${file}, then run bartleby build site again.`,
} as const;

/** What to do about an accent that makes the letter hard to read. */
export const contrastFixes = {
	/** In a dry run, before anything is written. */
	flag: "Pick a lighter --accent for a clearer icon.",
	/** After add icon. `command` runs it again with another accent. */
	replaceIcons: (command: string) =>
		`For a clearer icon, pick a lighter accent and replace these icons, as in ${command}.`,
	/** After a command that saves the accent and draws no icon. */
	setting: (file: string) =>
		`For a clearer icon, pick a lighter accent in ${file}, such as accent = "moss".`,
	/** After build site, which takes the accent from `file`. */
	rebuild: (file: string) =>
		`For a clearer icon, pick a lighter accent in ${file}, such as accent = "moss", then run bartleby build site again.`,
} as const;

/**
 * Printed to stderr. Bartleby still writes the files, so the advice has to
 * work after they're written, except in a dry run.
 */
export const warnings = {
	/** `fix` is one of contrastFixes. */
	lowContrast: (color: string, ratio: number, minimum: number, fix: string) =>
		`Warning: ${contrastProblem(color, ratio, minimum)}. ${fix}`,
	/** `file` is the social preview, and `fix` is one of taglineFixes. */
	longTagline: (length: number, file: string, fix: string) =>
		`Warning: the tagline is ${length} characters, so ${file} cuts it short. ${fix}`,
	/** `length` and `limit` are counts of characters. */
	longDescription: (file: string, length: number, limit: number) =>
		`Warning: the description in ${file} is ${length} characters, over ${limit}, so search results and link previews may cut it off.`,
	/** `length` and `limit` are counts of characters. */
	longMicroblog: (file: string, length: number, limit: number) =>
		`Warning: ${file} is ${length} characters, over Bluesky's limit of ${limit}. Shorten it before you post it.`,
	/**
	 * `values` are the ones that a command changed in `config`, but that `file`,
	 * the README, has from before, such as tagline.
	 */
	readmeMismatch: (
		file: string,
		values: string[],
		config: string,
		dryRun: boolean,
	) => {
		const one = values.length === 1;
		let match = one ? "doesn't match" : "don't match";
		if (dryRun) match = "wouldn't match";
		return `Warning: the ${listWords(values)} in ${file} ${match} ${config}. Change ${one ? "it" : "them"} in ${file} too.`;
	},
	/** `lines` are the ones in .gitignore that ignore site/, such as /site. */
	pageIgnored: (lines: string[]) =>
		`Warning: .gitignore ignores site/ with the ${lines.length === 1 ? "line" : "lines"} ${listWords(lines)}, so git leaves out site/index.md, and the site can't be built from the repository. Remove ${lines.length === 1 ? "that line" : "those lines"}. If another tool, such as MkDocs, builds into site/, set it to build into a different directory first.`,
	/** Another workflow publishes to `registries`, such as npm and PyPI, as publish.yml does. */
	otherPublisher: (workflow: string, registries: string[], ours: string) =>
		`Warning: ${workflow} publishes to ${listWords(registries)}, and so does ${ours}, so two workflows would try to publish each release. Delete one of them.`,
	/**
	 * `says` are the files that say the project has no license, and `id` is
	 * what --license takes, if Bartleby has the license's text. `rerun`
	 * replaces those files, and is left out in a dry run.
	 */
	noLicenseFile: (
		file: string,
		name: string,
		says: string[],
		id: string | undefined,
		rerun: string | undefined,
	) => {
		const problem = `Warning: ${file} says the license is ${name}, but there's no license file, so ${listWords(says)}`;
		if (rerun === undefined)
			return `${problem} would say this project has no license. ${id ? `Pass --license ${id} to add one` : "Add a license file first"}, or remove the license from ${file}.`;
		return `${problem} ${says.length === 1 ? "says" : "say"} this project has no license. ${id ? "To add one," : "Add a license file, then"} run ${rerun}, which replaces files without asking. If the project has no license, remove it from ${file}.`;
	},
	/**
	 * Files Bartleby may replace, in a directory that isn't in a git repository.
	 * `replacingNow` is true with --force, when there's no chance to commit first.
	 */
	noRepository: (files: string[], replacingNow: boolean) =>
		`Warning: this directory isn't in a git repository, so you can't undo replacing ${listWords(files)}.${replacingNow ? "" : " Run git init and commit your files first."}`,
	/** Files Bartleby may replace that changed since their last commit. */
	uncommittedChanges: (files: string[], replacingNow: boolean) =>
		`Warning: ${listWords(files)} ${files.length === 1 ? "has" : "have"} changes that aren't committed, so you can't undo replacing ${files.length === 1 ? "it" : "them"}.${replacingNow ? "" : " Commit the changes first."}`,
	/** Files Bartleby may replace that have never been committed. */
	neverCommitted: (files: string[], replacingNow: boolean) =>
		`Warning: ${listWords(files)} ${files.length === 1 ? "isn't" : "aren't"} committed, so you can't undo replacing ${files.length === 1 ? "it" : "them"}.${replacingNow ? "" : ` Commit ${files.length === 1 ? "it" : "them"} first.`}`,
	/**
	 * CHANGELOG.md lists changes under Unreleased when retire adds its Retired
	 * section. `retired` is false in a dry run, when there's nothing to undo.
	 */
	unreleasedKept: (file: string, retired: boolean) =>
		`Warning: ${file} lists changes under Unreleased that were never released. They stay there, below the Retired section. To release them first, ${retired ? "undo what bartleby retire changed, then run bartleby release and bartleby retire again" : "run bartleby release, then bartleby retire"}.`,
	/** Characters in the name, tagline, or address that the bundled Charter font doesn't have. */
	charactersLeftOut: (file: string, characters: string[]) =>
		`Warning: the bundled Charter font doesn't have ${listWords(characters)}, so ${file} leaves ${characters.length === 1 ? "it" : "them"} out.`,
	/** Sections of the page, `file`, with a heading and nothing under it. */
	emptySections: (file: string, sections: string[]) =>
		`Warning: ${file} has nothing under ${listWords(sections, "or")}, so the page leaves ${sections.length === 1 ? "it" : "them"} out. Write something there, then run bartleby build site again.`,
	/** A link in site/ to a directory, or to something that isn't there. */
	linkLeftOut: (link: string) =>
		`Warning: the page leaves out ${link}, because it's a link that doesn't lead to a file. To include what it leads to, put a copy in site/ instead.`,
	/** An item in ignored_warnings that Bartleby can't use. `similar` is what it was probably meant to be. */
	cannotIgnore: (file: string, item: string, similar: string | undefined) =>
		`Warning: ignored_warnings in ${file} has ${item ? item : "an empty item"}, which isn't a warning you can ignore. ${similar ? `Did you mean ${similar}?` : `To see the ones you can, go to ${SETTINGS_GUIDE}#ignore-a-warning`}`,
	/** Files in _site/ that build site didn't write, or wouldn't in a dry run. */
	notInBuild: (files: string[]) => {
		const one = files.length === 1;
		return `Warning: ${listWords(files)} ${one ? "isn't" : "aren't"} part of this build, so ${one ? "it" : "they"} may be left from an earlier one. Bartleby never deletes a file, so delete ${one ? "it" : "them"} yourself if you don't need ${one ? "it" : "them"}.`;
	},
} as const;

/** Something for the reader to fix, and how. */
export interface Problem {
	what: string;
	fix: string;
}

/** What bartleby check prints. */
export const checks = {
	oldRange: (file: string, range: string, version: string): Problem => ({
		what: `${file} runs Bartleby ${range}, which doesn't include ${version}.`,
		fix: "Run bartleby update.",
	}),
	missingSettings: (file: string, keys: string[]): Problem => ({
		what: `${file} has no ${listWords(keys, "or")}, and the project page needs ${keys.length === 1 ? "it" : "them"}.`,
		fix: "Run bartleby update.",
	}),
	noPage: (page: string, workflow: string): Problem => ({
		what: `${workflow} builds the project page, but there's no ${page}.`,
		fix: "Run bartleby add site.",
	}),
	noTitle: (page: string): Problem => ({
		what: `${page} has no # title, and the project page needs it.`,
		fix: `Start ${page} with a line such as # Lantern.`,
	}),
	/** `lines` are the ones in .gitignore that ignore site/, such as /site. */
	pageIgnored: (page: string, lines: string[]): Problem => ({
		what: `.gitignore ignores ${page} with the ${lines.length === 1 ? "line" : "lines"} ${listWords(lines)}, so the site can't be built from the repository.`,
		fix: `Remove ${lines.length === 1 ? "that line" : "those lines"}.`,
	}),
	/** Another workflow publishes to `registries`, such as npm and PyPI, as publish.yml does. */
	otherPublisher: (
		workflow: string,
		registries: string[],
		ours: string,
	): Problem => ({
		what: `${workflow} publishes to ${listWords(registries)}, and so does ${ours}, so two workflows would try to publish each release.`,
		fix: "Delete one of them.",
	}),
	brokenLink: ({ file, line, url }: FoundLink): Problem => ({
		what: `${file} links to ${url} on line ${line}, and there's no such file.`,
		fix: "Fix the link or add the file.",
	}),
	noUnreleased: (file: string): Problem => ({
		what: `${file} has no Unreleased section, and bartleby release needs it.`,
		fix: "Add a ## Unreleased heading above the latest version.",
	}),
	/** `repository` is such as you/project. */
	noPackageRepository: (workflow: string, repository: string): Problem => ({
		what: `package.json has no repository, and npm needs it before ${workflow} can publish.`,
		fix: `Run npm pkg set repository.type=git repository.url=git+https://github.com/${repository}.git to add it.`,
	}),
	/** npm ci, in the publish workflow, installs only from a lockfile. */
	noLockfile: (workflow: string): Problem => ({
		what: `There's no package-lock.json, and ${workflow} runs npm ci, which needs it.`,
		fix: "Run npm install --package-lock-only to make one, then commit it.",
	}),
	/** Each repository as its file writes it. */
	otherPackageRepository: (
		written: string,
		file: string,
		saved: string,
		workflow: string,
	): Problem => ({
		what: `package.json says the repository is ${written}, and ${file} says it's ${saved}. npm needs the one in package.json to match the GitHub repository before ${workflow} can publish.`,
		fix: "Correct the one that's wrong.",
	}),
	/** The two texts come first, because they can end with a period of their own. */
	differentTagline: (
		what: "description" | "line under the title",
		file: string,
		text: string,
		config: string,
		tagline: string,
	): FileWarning => ({
		name: "tagline-mismatch",
		file,
		text: `"${text}" is the ${what} in ${file}, and "${tagline}" is the tagline in ${config}.`,
	}),
	differentValue: (
		what: "name" | "author" | "license",
		fileA: string,
		valueA: string,
		fileB: string,
		valueB: string,
	): FileWarning => ({
		name: `${what}-mismatch`,
		file: fileA,
		text: `${fileA} says the ${what} is ${valueA}, and ${fileB} says it's ${valueB}.`,
	}),
	/** For a license `file` that Bartleby doesn't recognize. `id` is such as MIT, and `title` is such as MIT License. */
	otherLicense: (
		config: string,
		id: string,
		file: string,
		title: string,
	): FileWarning => ({
		name: "license-mismatch",
		file,
		text: `${config} says the license is ${id}, but ${file} doesn't look like the ${title}.`,
	}),
	/** What only one of the two has. Either list can be empty, but not both. */
	differentKeywords: (
		file: string,
		onlyKeywords: string[],
		config: string,
		onlyTopics: string[],
	): FileWarning => {
		const parts = [];
		if (onlyKeywords.length > 0)
			parts.push(`only the keywords have ${listWords(onlyKeywords)}`);
		if (onlyTopics.length > 0)
			parts.push(`only the topics have ${listWords(onlyTopics)}`);
		return {
			name: "topics-mismatch",
			file,
			text: `The keywords in ${file} and the topics in ${config} differ: ${parts.join(", and ")}.`,
		};
	},
	/** A link to a page in the docs directory that isn't under Contents in `index`, the docs' index.md. */
	linkNotOnSite: (
		{ file, line, url, to }: FoundLink,
		index: string,
	): FileWarning => ({
		name: "docs-not-listed",
		// The page that isn't listed, as in build site, not the one with the link.
		file: to,
		text: `${file} links to ${url} on line ${line}. That page isn't under Contents in ${index}, so the link goes to the repository.`,
	}),
	differentFile: (file: string): FileWarning => ({
		name: "file-diverged",
		file,
		text: `${file} isn't the same as Bartleby's version.`,
	}),
	noRange: (file: string, runs: string, range: string): FileWarning => ({
		name: "no-version-range",
		file,
		text: `${file} runs Bartleby ${runs}. Bartleby uses a range such as ${range}.`,
	}),
	/** A Pages workflow that runs a script of the project's own, such as npm run site. */
	notBartleby: (file: string): FileWarning => ({
		name: "not-compared",
		file,
		text: `${file} doesn't run Bartleby itself, so check didn't compare it.`,
	}),
	/** A Pages workflow that runs whichever Bartleby is installed, as in npx bartleby. */
	noVersion: (file: string): FileWarning => ({
		name: "not-compared",
		file,
		text: `${file} doesn't say which version of Bartleby it runs, so check didn't compare it.`,
	}),
	emptySections: (file: string, sections: string[]) =>
		`${file} has nothing under ${listWords(sections, "or")}.`,
	missingSection: (file: string, heading: string): FileWarning => ({
		name: "missing-section",
		file,
		text: `${file} has no ${heading} section.`,
	}),
	renamedSection: (
		file: string,
		called: string,
		heading: string,
	): FileWarning => ({
		name: "renamed-section",
		file,
		text: `${file} has a section called ${called}. Bartleby calls it ${heading}.`,
	}),
	/** How to see the differences in files that update can replace. */
	compareFiles: (files: string[]) =>
		`To compare ${listWords(files)} with Bartleby's ${files.length === 1 ? "version" : "versions"}, run bartleby update.`,
	/** update changes only the version in the Pages workflow, so add site compares it. */
	compareWorkflow: (workflow: string, page: string) =>
		`To compare ${workflow} with Bartleby's version, run bartleby add site. When it asks about ${page}, pick No to keep yours.`,
	/** For a project with little more than a bartleby.toml. */
	noFiles: (version: string) =>
		[
			`No problems found. This project has no files to compare with Bartleby ${version}.`,
			"",
			"To add some, such as a README or project page, run bartleby init.",
		].join("\n"),
	/**
	 * Everything check found. `unwritten` are the sections with nothing in them
	 * yet, `mismatches` are differences between the project's own files,
	 * `differences` are from Bartleby, and `comparisons` say how to see them.
	 * `ignored` says how many of both the project ignores, if it does.
	 */
	report: (
		problems: Problem[],
		unwritten: string[],
		mismatches: FileWarning[],
		differences: FileWarning[],
		comparisons: string[],
		ignored: string | undefined,
		version: string,
	) => {
		const lines = [];
		const found = problems.length + mismatches.length + differences.length;
		if (found === 0 && ignored === undefined)
			lines.push(
				`No problems found. This project matches Bartleby ${version}.`,
			);
		else if (problems.length === 0) lines.push("No problems found.");
		else
			lines.push(
				`Found ${problems.length} ${problems.length === 1 ? "problem" : "problems"}:`,
				...problems.flatMap(({ what, fix }) => [`  ${what}`, `    ${fix}`]),
			);
		if (unwritten.length > 0)
			lines.push(
				"",
				"Still to write:",
				...unwritten.map((line) => `  ${line}`),
			);
		if (mismatches.length > 0)
			lines.push(
				"",
				"Differences between this project's files:",
				...mismatches.map((found) => `  ${withName(found)}`),
			);
		if (differences.length > 0)
			lines.push(
				"",
				`Differences from Bartleby ${version}:`,
				...differences.map((found) => `  ${withName(found)}`),
			);
		for (const line of comparisons) lines.push("", line);
		if (ignored !== undefined) lines.push("", ignored);
		return lines.join("\n");
	},
} as const;

/** A shell reads an unquoted # as the start of a comment, so it drops a color such as #8db872. */
const quoteHex =
	"In a shell, quote a color that starts with #, as in --accent '#8db872'.";

/** What every setting for an address takes. */
export const webAddress =
	"a full web address that starts with https:// or http://";

/** Why Bartleby didn't ask for a missing value. */
const noQuestions = {
	outsideTerminal: "Bartleby only asks questions when it runs in a terminal",
	withNoInput: "--no-input turns off questions",
};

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
	cannotWrite: (file: string, reason: string) =>
		new BartlebyError(
			`Could not write ${file}`,
			reason,
			"Fix that, then run the command again.",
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
	invalidRepository: (flag: string, value: string) =>
		new BartlebyError(
			`Could not use "${value}" as the repository`,
			`it should be ${webAddress}`,
			`Pass ${flag} with the repository's address, such as ${flag} https://github.com/you/project.`,
			EXIT_USAGE,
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
