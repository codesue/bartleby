import type { FoundLink } from "../commands/build/links.js";
import type { FileWarning } from "../ignored.js";
import { listWords } from "./shared.js";
import { withName } from "./warnings.js";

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
		what: `The repository is ${written} in package.json and ${saved} in ${file}. npm needs the one in package.json to match the GitHub repository before ${workflow} can publish.`,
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
		text: `The ${what} is ${valueA} in ${fileA} and ${valueB} in ${fileB}.`,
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
		text: `The license in ${config} is ${id}, but ${file} doesn't look like the ${title}.`,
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
		text: `${file} doesn't set the version of Bartleby it runs, so check didn't compare it.`,
	}),
	/** A font that isn't there, though `fontsCss` is the same as Bartleby's and uses it. */
	missingFont: (file: string, fontsCss: string): FileWarning => ({
		name: "file-diverged",
		file,
		text: `${file} is missing, and ${fontsCss} uses it. To add it, run bartleby update.`,
	}),
	/** Fonts from an earlier Bartleby. `files` are names in `directory`, such as styles/fonts. */
	unusedFonts: (
		directory: string,
		fontsCss: string,
		files: string[],
	): FileWarning => {
		const them = files.length === 1 ? "it" : "them";
		return {
			name: "unused-fonts",
			file: directory,
			text: `${fontsCss} no longer uses ${listWords(files)}. If nothing else in this project uses ${them}, delete ${them} from ${directory}/.`,
		};
	},
	/** What `file` still needs: an introduction, text in its empty `sections`, or both. */
	stillToWrite: (file: string, noIntro: boolean, sections: string[]) => {
		const nothing = `nothing under ${listWords(sections, "or")}`;
		if (!noIntro) return `${file} has ${nothing}.`;
		if (sections.length === 0) return `${file} has no introduction.`;
		return `${file} has no introduction, and ${nothing}.`;
	},
	/** For a security policy, `file`, that still has the question from Bartleby's template. */
	unansweredSecurity: (file: string) =>
		`${file} doesn't cover what counts as a security problem.`,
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
	/**
	 * How to see the differences in files that update can replace. In a
	 * terminal, update offers to show them. Outside one, only a dry run with
	 * --force does.
	 */
	compareFiles: (files: string[], inTerminal: boolean) => {
		const compare = `To compare ${listWords(files)} with Bartleby's ${files.length === 1 ? "version" : "versions"}, run bartleby update`;
		if (inTerminal) return `${compare}.`;
		return `${compare} --dry-run --force. The --dry-run flag keeps your files as they are. Without it, --force replaces every file that differs.`;
	},
	/** update changes only the version in the Pages workflow, so add site compares it. */
	compareWorkflow: (workflow: string, page: string, inTerminal: boolean) => {
		const compare = `To compare ${workflow} with Bartleby's version, run bartleby add site`;
		if (inTerminal)
			return `${compare}. When it asks about ${page}, pick No to keep yours.`;
		return `${compare} --dry-run --force. It compares ${page} too. The --dry-run flag keeps your files as they are. Without it, --force replaces both.`;
	},
	/** For a project with little more than a bartleby.toml. */
	noFiles: (version: string) =>
		[
			`No problems found. This project has no files to compare with Bartleby ${version}.`,
			"",
			"To add some, such as a README or project page, run bartleby init in the project's directory.",
		].join("\n"),
	/**
	 * Everything check found. `unwritten` are the sections with nothing in them
	 * yet, `mismatches` are differences between the project's own files,
	 * `differences` are from Bartleby, and `comparisons` show how to see them.
	 * `ignored` is the line with how many of both the project ignores, if any.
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
