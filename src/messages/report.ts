import type { FoundLink } from "../commands/build/links.js";
import type { DiffLine } from "../diff.js";
import type { Registry } from "../registries.js";
import type { Step } from "../steps.js";
import {
	type Change,
	DOCS_GUIDE,
	describeChange,
	freshCopy,
	LOCKING_GUIDE,
	linkLines,
	listWords,
	OTHER_HOSTS_GUIDE,
	PAGES_GUIDE,
	PUBLIC_GUIDE,
	PUBLISHING_GUIDE,
	REPOSITORY,
	SOCIAL_PREVIEW_GUIDE,
} from "./shared.js";

const saving = (saves: string[] | undefined) =>
	saves?.length ? `saves ${listWords(saves)}` : "";

const DIFF_MARKS = { kept: " ", removed: "-", added: "+" };

/** A changed or unchanged line, marked and indented, such as "  + ## Usage". */
const diffLine = ({ kind, text }: DiffLine) =>
	`  ${DIFF_MARKS[kind]} ${text}`.trimEnd();

/** What to expect when a printed git cherry-pick conflicts in `files`, which the git restore after it resolves. */
const restoreResolves = (files: string[]) =>
	`If git reports a conflict in ${listWords(files, "or")}, the git restore command resolves it.`;

/** What comes after the line about a page that isn't on the site. Nothing if it has no links to it. */
const linksToIt = (links: FoundLink[]) => {
	if (links.length === 0) return "";
	const intro =
		links.length === 1 ? "This link to it goes" : "These links to it go";
	const lines = linkLines(links).map((line) => `  ${line}`);
	return ["", `  ${intro} to the repository instead:`, ...lines].join("\n");
};

/** Unchanged files, as in "20 files as they are". */
const filesAsTheyAre = (count: number) =>
	count === 1 ? "1 file as it is" : `${count} files as they are`;

/** One line per planned file. `file` is the path as shown to the reader. */
/** The setting that lets a workflow publish the page, and the site's own domain if it has one. */
function pagesSource(domain: string | undefined): string {
	const source = "set Source to GitHub Actions.";
	if (!domain) return source;
	return `${source} Then set Custom domain to ${domain}, before you change the domain's DNS records.`;
}

export const report = {
	dryRun: {
		new: (file: string, saves?: string[]) =>
			`Would write ${file} (${["new", saving(saves)].filter(Boolean).join("; ")})`,
		/** A font that only the new version of `needs`, such as fonts.css, uses. */
		newIfReplaced: (file: string, needs: string) =>
			`Would write ${file} (new, if you replace ${needs})`,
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
		/** build site, which counts the unchanged files in one line. */
		unchangedCount: (count: number) =>
			`Would leave ${filesAsTheyAre(count)} (no changes)`,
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
		/** pyproject.toml declares dynamic = ["version"], and Bartleby doesn't know where the version comes from. */
		versionElsewhere: (version: string) =>
			`Would leave pyproject.toml as it is. Its version comes from somewhere else. If that's a file, you'd set ${version} there by hand. If it's the git tag, there's nothing to change.`,
		/** `source` is a file or a Python name, such as src/demo/about.py or demo.__version__. */
		versionFromFile: (source: string, version: string) =>
			`Would leave pyproject.toml as it is. Its version comes from ${source}, so you'd set ${version} there by hand.`,
		/** Neither --install-globally nor install_globally is set, for the npm package `name`. */
		assumesNotGlobal: (name: string) =>
			`The release notes would use npm install for ${name}. If people should install it globally, pass --install-globally.`,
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
		unchangedCount: (count: number) =>
			`Left ${filesAsTheyAre(count)} (no changes)`,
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
		versionElsewhere: (version: string) =>
			`Left pyproject.toml as it is. Its version comes from somewhere else. If that's a file, set ${version} there by hand, and add that file to the commit. If it's the git tag, there's nothing to change.`,
		versionFromFile: (source: string, version: string) =>
			`Left pyproject.toml as it is. Its version comes from ${source}, so set ${version} there by hand, and add that file to the commit.`,
		/** The release can't run again, so this shows what to change by hand. */
		assumesNotGlobal: (name: string) =>
			`The release notes use npm install for ${name}. If people should install it globally, set install_globally = true in bartleby.toml, and add -g to the command in the release notes.`,
	},
	/** After you ask to see the changes, before the question comes again. Also under each file that a dry run with --force would replace. */
	changedLines: (file: string, groups: DiffLine[][]) =>
		[
			`Replacing ${file} removes the lines marked - and adds the lines marked +:`,
			groups.map((lines) => lines.map(diffLine).join("\n")).join("\n  ...\n"),
		].join("\n"),
	canceled: "Canceled. No files changed.",
	/**
	 * `file` has to change with `settings`. If it has edits, `toEdit` are all
	 * the files that do.
	 */
	keptFile: (settings: string[], file: string, toEdit: string[]) => {
		const kept = `No files changed. Changing the ${listWords(settings)} also changes ${file}, which you kept.`;
		if (toEdit.length === 0) return kept;
		return `${kept} To keep your edits, change ${listWords([...toEdit, "bartleby.toml"])} by hand.`;
	},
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
	/** When the site might not be on GitHub Pages, before the step that locks the workflow's actions. */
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
	 * After init starts a project with a page and no changelog. It has no version
	 * tags to publish the page, so you run the workflow yourself. `onPages` and
	 * `domain` are the same as for pagesNext.
	 */
	publishFromMain: (onPages: boolean, domain?: string): Step => ({
		text: onPages
			? "To publish the page, go to the repository on GitHub:"
			: "If the site will be on GitHub Pages, go to the repository on GitHub to publish it:",
		list: [
			`In Settings, under Pages, ${pagesSource(domain)}`,
			"In the Actions tab, pick Pages, and run the workflow from main. Run it again each time you want to update the page.",
		],
		more: { text: "To use the gh CLI instead:", link: PAGES_GUIDE },
	}),
	/**
	 * After add docs, add site, or init writes the Pages workflow.
	 * `onPages` is true for a github.io address. Any other might be on another
	 * host. `domain` is the one to set for this repository, if it needs one.
	 */
	pagesNext: (onPages: boolean, domain?: string): Step => ({
		text: onPages
			? "Before you publish the page, change these in the repository's Settings:"
			: "If the site will be on GitHub Pages, change these in the repository's Settings before you publish it:",
		list: [
			`Under Pages, ${pagesSource(domain)}`,
			"Under Environments, open github-pages and add a deployment tag rule for v*, so a version tag can publish the page.",
			"In github-pages, also add a branch rule for release/*, so you can republish the page from a release branch.",
		],
		more: {
			text: "To change them with the gh CLI instead:",
			link: PAGES_GUIDE,
		},
	}),
	/** After init starts a project that's on npm. Bartleby writes no package.json, and `version` is the one it saved in bartleby.toml. */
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
	 * After add github or init writes the publish workflow. PyPI can trust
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
	/** After add github or init writes the security policy, `file`. A new repository is private, and GitHub has the form only for public ones. */
	reportPrivately: (file: string, repository: string): Step => ({
		text: `After the repository is public, turn on private vulnerability reporting, so people can use the form that ${file} links to:`,
		commands: [
			`gh api -X PUT repos/${repository}/private-vulnerability-reporting`,
		],
		more: {
			text: "To learn what to check before you make the repository public, and what else to do after:",
			link: PUBLIC_GUIDE,
		},
	}),
	/** After a command writes the page, or update changes a project that has one. */
	previewPage: {
		text: "To preview the page locally, run:",
		commands: ["bartleby build site", "bartleby preview site"],
	},
	/** After add social-preview writes the picture for the first time. */
	usePicture: {
		text: "Next, add the picture to the <head> of your pages. The guide has the tags:",
		link: SOCIAL_PREVIEW_GUIDE,
	},
	/**
	 * After add docs or init writes `file`, the first page. `isFirst` is
	 * true when no other step comes before this one.
	 */
	docsNext: (file: string, name: string, isFirst: boolean): Step => ({
		text: `${isFirst ? "Next" : "Before you publish the docs"}, write the first page in ${file}. Describe what ${name} does, how to install it, and how to try it. Then list your other pages under Contents.`,
		more: { text: "To learn more about writing docs:", link: DOCS_GUIDE },
	}),
	/** After add docs or init. `address` leads from site/ to the first page. */
	linkDocs: (address: string): Step => ({
		text: "To link to the docs from the project page, add a Docs section to site/index.md, or remove the comment marks around the one that's there:",
		markdown: [
			"## Docs",
			"",
			`- [Getting started](${address}): Install it and try it.`,
		],
	}),
	previewDocs: {
		text: "To preview the page and docs locally, run:",
		commands: ["bartleby build site", "bartleby preview site"],
	},
	freshCopy: { text: freshCopy },
	/** After a new fonts.css replaces one that used other fonts. `commands` delete them. */
	oldFonts: (commands: string[]): Step => ({
		text: "Bartleby's styles no longer use some of the fonts in this project. If nothing else here uses them, delete them:",
		commands,
	}),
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
		"Bartleby will also add a project page, as the home page for your docs site.",
	/** When you choose not to add to the project at the path. */
	nothingChanged: "No files changed.",
	/** When nothing is ticked in init. */
	nothingChosen: "You didn't choose anything to add, so no files changed.",
	/** When you choose to add a license file before running init. */
	licenseFirst:
		"No files changed. Add a license file, then run bartleby init again.",
	/** When you choose to release what's under Unreleased before retiring a project. */
	releaseFirst:
		"No files changed. Run bartleby release, then run bartleby retire again.",
	/** After update. `since` is the version the project was on, if its Pages workflow has one. */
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
	/** Before the first thing a command prints, when the project is above the directory it runs in. */
	usingProject: (directory: string) =>
		`Using the project in ${directory}, where bartleby.toml is.`,
	/** Before the other steps, when the command runs outside the project's directory. */
	goToProject: (command: string): Step => ({
		text: "First, go to the project's directory:",
		commands: [command],
	}),
	/** After init, release, or retire saves its steps in `file`. */
	stepsSaved: (file: string): Step => ({
		text: `These steps are also in ${file}, in case you want to finish later.`,
	}),
	/** What a command does to the steps left from an earlier run. */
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
	 * After init starts a project. `starts` is true unless the directory is a git repository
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
	/** After init changes files in a git repository, before any other step. */
	commitChanges: { text: "Next, look over the changes, then commit them." },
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
	 * git first: nothing after a step that commits, or "init and commit" when
	 * startRepository comes before this.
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
