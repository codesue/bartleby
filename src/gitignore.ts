// Directories git should ignore. Bartleby keeps drafts and saved steps in
// .bartleby/, which holds a .gitignore that ignores everything in it, so a
// project's own .gitignore needs no line for it. `build site` writes the page
// to _site/, which each project's .gitignore covers.
import path from "node:path";
import { readIfExists } from "./files.js";
import type { Plan } from "./plan.js";

/** Bartleby's directory in a project. Git ignores it through the .gitignore inside it. */
export const BARTLEBY_DIRECTORY = ".bartleby/";

/** Where Bartleby writes drafts, such as posts and release notes. */
export const DRAFTS_DIRECTORY = ".bartleby/drafts/";

/** Where Bartleby saves the steps that are left after a command. */
export const NEXT_STEPS_DIRECTORY = ".bartleby/next-steps/";

/** Where the drafts about retiring a project go. */
export const FAREWELL_DIRECTORY = `${DRAFTS_DIRECTORY}farewell/`;

/** Where `bartleby build site` writes the page. It's build output, so git ignores it. */
export const SITE_DIRECTORY = "_site/";

/** Where the page you edit is. Git should keep it. */
const PAGE_DIRECTORY = "site/";

/** The .gitignore inside .bartleby/: it ignores the directory, itself included. */
const BARTLEBY_IGNORE = "# Bartleby's drafts stay out of git.\n*\n";

/** The lines that ignore `directory`, such as _site/, /_site, and _site/**. */
function directoryPatterns(directory: string): Set<string> {
	const name = directory.replace(/\/$/, "");
	return new Set(
		["", "/", "**/"].flatMap((prefix) =>
			["", "/", "/*", "/**"].map((suffix) => `${prefix}${name}${suffix}`),
		),
	);
}

/** The lines in this gitignore text that ignore `directory`. A later "!" line undoes the ones before it. */
function linesIgnoring(text: string, directory: string): string[] {
	const patterns = directoryPatterns(directory);
	let lines: string[] = [];
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (patterns.has(line)) lines.push(line);
		else if (line.startsWith("!") && patterns.has(line.slice(1))) lines = [];
	}
	return lines;
}

/**
 * The lines in the .gitignore in `root` that ignore site/, where the page you
 * edit is. GitHub's .gitignore for Python has one, because MkDocs builds into
 * site/.
 */
export async function pageIgnoredBy(root: string): Promise<string[]> {
	const text = await readIfExists(path.join(root, ".gitignore"), ".gitignore");
	return linesIgnoring(text ?? "", PAGE_DIRECTORY);
}

/**
 * Plans adding _site/ to the .gitignore in `root`, unless that .gitignore
 * already ignores it. Every other line is kept.
 */
export async function planSiteIgnore(plan: Plan, root: string): Promise<void> {
	const file = path.join(root, ".gitignore");
	const text = (await readIfExists(file, plan.display(file))) ?? "";
	if (linesIgnoring(text, SITE_DIRECTORY).length > 0) return;
	const separator = text === "" || text.endsWith("\n") ? "" : "\n";
	plan.addLine(file, `${text}${separator}${SITE_DIRECTORY}\n`, SITE_DIRECTORY);
}

/**
 * Plans writing .bartleby/.gitignore in `root`, so git ignores what's in there.
 * A .gitignore already there is left as it is.
 */
export async function planBartlebyIgnore(
	plan: Plan,
	root: string,
): Promise<void> {
	const file = path.join(root, BARTLEBY_DIRECTORY, ".gitignore");
	const text = await readIfExists(file, plan.display(file));
	if (text === undefined) plan.write(file, BARTLEBY_IGNORE);
}
