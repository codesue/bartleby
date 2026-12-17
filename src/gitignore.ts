// Folders git should ignore. Bartleby keeps drafts in .bartleby/drafts/, and
// .bartleby/ holds a .gitignore that ignores everything in it, so a project's
// own .gitignore needs no line for it. `build site` writes the page to _site/,
// which each project's .gitignore covers.
import path from "node:path";
import { readIfExists } from "./files.js";
import type { Plan } from "./plan.js";

/** Bartleby's folder in a project. Git ignores it through the .gitignore inside it. */
export const BARTLEBY_FOLDER = ".bartleby/";

/** Where Bartleby writes drafts, such as posts and release notes. */
export const DRAFTS_FOLDER = ".bartleby/drafts/";

/** Where `bartleby build site` writes the page. It's build output, so git ignores it. */
export const SITE_FOLDER = "_site/";

/** The .gitignore inside .bartleby/: it ignores the folder, itself included. */
const BARTLEBY_IGNORE = "# Bartleby's drafts stay out of git.\n*\n";

/** The lines that ignore `folder`, such as _site/, /_site, and _site/**. */
function folderPatterns(folder: string): Set<string> {
	const name = folder.replace(/\/$/, "");
	return new Set(
		["", "/", "**/"].flatMap((prefix) =>
			["", "/", "/*", "/**"].map((suffix) => `${prefix}${name}${suffix}`),
		),
	);
}

/** True when these gitignore lines ignore `folder`. A later "!" line undoes an earlier one. */
function ignoresFolder(text: string, folder: string): boolean {
	const patterns = folderPatterns(folder);
	let ignored = false;
	for (const raw of text.split(/\r?\n/)) {
		const line = raw.trim();
		if (patterns.has(line)) ignored = true;
		else if (line.startsWith("!") && patterns.has(line.slice(1)))
			ignored = false;
	}
	return ignored;
}

/**
 * Plans adding _site/ to the .gitignore in `root`, unless that .gitignore
 * already ignores it. Every other line is kept. Returns true when it plans the line.
 */
export async function planSiteIgnore(
	plan: Plan,
	root: string,
): Promise<boolean> {
	const file = path.join(root, ".gitignore");
	const text = (await readIfExists(file, plan.display(file))) ?? "";
	if (ignoresFolder(text, SITE_FOLDER)) return false;
	const separator = text === "" || text.endsWith("\n") ? "" : "\n";
	plan.addLine(file, `${text}${separator}${SITE_FOLDER}\n`, SITE_FOLDER);
	return true;
}

/**
 * Plans writing .bartleby/.gitignore in `root`, so git ignores the drafts.
 * A .gitignore already there is left as it is.
 */
export async function planBartlebyIgnore(
	plan: Plan,
	root: string,
): Promise<void> {
	const file = path.join(root, BARTLEBY_FOLDER, ".gitignore");
	const text = await readIfExists(file, plan.display(file));
	if (text === undefined) plan.write(file, BARTLEBY_IGNORE);
}
