// A project's license. `bartleby init --license` can write MIT and Apache-2.0,
// and a project you already have can have any license file. A project has none
// by default: its README carries a copyright notice instead.
import { readdir } from "node:fs/promises";
import path from "node:path";
import { CONFIG_FILE, type ProjectConfig, textSetting } from "./config.js";
import type { Context } from "./context.js";
import { readIfExists } from "./files.js";
import { errors, listWords } from "./messages.js";
import type { Plan } from "./plan.js";
import { render } from "./templates.js";

export interface License {
	/** What the README calls it, as in "released under the MIT License". */
	title: string;
	/** The file the README links to. */
	file: string;
}

/** A license Bartleby has the text of. */
export interface KnownLicense extends License {
	/** The SPDX identifier, as passed to --license and saved in bartleby.toml. */
	id: string;
	/** The template for LICENSE, in templates/. */
	template: string;
	/** Text that every copy of this license has. */
	wording: RegExp;
}

const LICENSE_FILE = "LICENSE";

export const LICENSES: readonly KnownLicense[] = [
	{
		id: "MIT",
		title: "MIT License",
		file: LICENSE_FILE,
		template: "license/MIT.njk",
		wording: /MIT License/i,
	},
	{
		id: "Apache-2.0",
		title: "Apache License 2.0",
		file: LICENSE_FILE,
		template: "license/Apache-2.0.njk",
		wording: /Apache License\s+Version 2\.0/i,
	},
];

/** The names a license file goes by, such as LICENSE, LICENSE.md, and COPYING. */
const LICENSE_NAMES = /^(licen[cs]e|copying)(\.(md|txt|rst))?$/i;

/** The names it goes by when it names the license too, such as LICENSE-MIT and MIT-LICENSE.txt. */
const NAMED_LICENSES =
	/^(licen[cs]e[-.](mit|apache|bsd|isc|mpl|[al]?gpl)[\w.-]*|mit-licen[cs]e(\.(md|txt|rst))?|unlicense(\.(md|txt|rst))?)$/i;

/** What the README calls a license that Bartleby doesn't recognize. */
const UNKNOWN_TITLE = "terms in its license file";

/** What the README calls a choice of licenses, such as LICENSE-MIT and LICENSE-APACHE. */
const SEVERAL_TITLE = "terms in its license files";

const ids = () => LICENSES.map((license) => license.id);

/** The license with this identifier, ignoring case, or undefined. */
function findLicense(id: string): KnownLicense | undefined {
	const wanted = id.trim().toLowerCase();
	return LICENSES.find((license) => license.id.toLowerCase() === wanted);
}

/** The license a project's files name, by its identifier or title, or undefined. */
export function licenseByName(name: string): KnownLicense | undefined {
	const title = name.toLowerCase();
	return (
		findLicense(name) ??
		LICENSES.find((license) => license.title.toLowerCase() === title)
	);
}

/**
 * Whether `name`, the license in package.json or pyproject.toml, can mean
 * `license`. Names vary, such as MIT, MIT License, and Apache Software
 * License, so it looks for the license's first word. True when it
 * can't be sure, because Bartleby doesn't recognize the project's license file or
 * the name only points to one.
 */
export function showsLicense(name: string, license: License): boolean {
	const known = LICENSES.find(({ title }) => title === license.title);
	if (!known || /^see license/i.test(name)) return true;
	const [word = ""] = known.title.split(" ");
	return new RegExp(`\\b${word}\\b`, "i").test(name);
}

/** The license from --license. An identifier Bartleby has no text for is an error. */
export function licenseFromFlag(value: string): KnownLicense {
	const license = findLicense(value);
	if (!license)
		throw errors.unknownLicense(
			value,
			listWords(ids()),
			ids()
				.map((id) => `--license ${id}`)
				.join(" or "),
		);
	return license;
}

/** The names of the license files in `root`: only the main one, such as LICENSE, if it has one. */
async function licenseFiles(root: string): Promise<string[]> {
	const entries = await readdir(root, { withFileTypes: true });
	const names = entries
		.filter((entry) => entry.isFile())
		.map((entry) => entry.name)
		.sort();
	const main = names.find((name) => LICENSE_NAMES.test(name));
	if (main !== undefined) return [main];
	return names.filter((name) => NAMED_LICENSES.test(name));
}

/** The license in the project's license file, or undefined if it has none. */
export async function licenseInFile(
	root: string,
): Promise<License | undefined> {
	const [file, another] = await licenseFiles(root);
	if (file === undefined) return undefined;
	if (another !== undefined) return { title: SEVERAL_TITLE, file };
	const text = (await readIfExists(path.join(root, file), file)) ?? "";
	// A longer license can name another one, so look only at the start.
	const start = text.slice(0, 300);
	const known = LICENSES.find((license) => license.wording.test(start));
	return { title: known?.title ?? UNKNOWN_TITLE, file };
}

/** The license saved in bartleby.toml, or undefined if none is saved. One that Bartleby has no text for is an error. */
export function savedLicense(config: ProjectConfig): KnownLicense | undefined {
	const saved = textSetting(config, "license");
	if (saved === undefined) return undefined;
	const license = findLicense(saved);
	if (!license)
		throw errors.badSavedValue(
			CONFIG_FILE,
			"license",
			saved,
			`one of ${ids().join(" or ")}`,
		);
	return license;
}

/**
 * The project's license: the one its license file has, or else the one saved
 * in bartleby.toml. Undefined if it has neither.
 */
export async function projectLicense(
	config: ProjectConfig,
	root: string,
): Promise<License | undefined> {
	const saved = savedLicense(config);
	return (await licenseInFile(root)) ?? saved;
}

/** `contents`, with the year in its copyright notice as `existing` has it. The year is when you started, so a new year isn't an edit. */
export function keepYear(contents: string, existing: string): string {
	const notice = /^(Copyright (?:©|\(c\)) )(\d{4})\b/m;
	const year = notice.exec(existing)?.[2];
	if (year === undefined) return contents;
	return contents.replace(notice, `$1${year}`);
}

/** Plans LICENSE with the current year and the author. */
export async function planLicense(
	plan: Plan,
	root: string,
	license: KnownLicense,
	author: string,
	ctx: Context,
): Promise<Plan> {
	return plan.write(
		path.join(root, license.file),
		await render(license.template, { year: ctx.now.getFullYear(), author }),
		keepYear,
	);
}
