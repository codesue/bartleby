import { freshCopy, REPOSITORY, TAGLINE_LENGTH, tagline } from "./shared.js";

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
		socialPreview: examples([
			["bartleby add social-preview", "from bartleby.toml"],
			["bartleby add social-preview --out static", "into static/"],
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
		socialPreview: {
			description:
				"Add social-preview.png, the picture that a shared link to your site shows, for a site that Bartleby doesn't build. It has the project's name, tagline, and address. A page made with bartleby build site already has one.",
			name: "The project's name as people see it, such as Bartleby.",
			siteUrl:
				"The site's address, such as https://you.github.io/project/, not the author's website. The picture shows it.",
			accent:
				"An accent name (blue, coral, moss, teal, or plum) or a hex color such as 8db872. A named accent colors the address.",
			out: "Directory to write to, saved as social_preview_directory in bartleby.toml. Defaults to the saved directory, then public/ if there is one, then images/.",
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
				"Add .github/: issue templates, a pull request template, SECURITY.md, dependabot.yml, and a workflow that publishes to the registries when you push a version tag. Prints the gh commands that create the repository, or set its description, website, and topics, and never runs them.",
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
				"Write a plain-text post for Mastodon and Bluesky into .bartleby/drafts/ or the directory you name with --out. Pick a template.",
		},
		newsletter: {
			description:
				"Write a Markdown newsletter post into .bartleby/drafts/ or the directory you name with --out. Pick a template.",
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
		out: "Directory to write to, instead of .bartleby/drafts/. Git ignores drafts only in .bartleby/drafts/.",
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
