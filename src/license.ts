// The licenses `bartleby new --license` can write. A project has none by
// default: its README carries a copyright notice instead.
import { CONFIG_FILE, type ProjectConfig, textSetting } from "./config.js";
import { errors, listWords } from "./messages.js";

export interface License {
	/** The SPDX identifier, as passed to --license and saved in .bartleby.toml. */
	id: string;
	/** The name the README links to LICENSE with. */
	title: string;
	/** The template for LICENSE, in templates/. */
	template: string;
}

export const LICENSES: readonly License[] = [
	{ id: "MIT", title: "MIT License", template: "license/MIT.njk" },
	{
		id: "Apache-2.0",
		title: "Apache License 2.0",
		template: "license/Apache-2.0.njk",
	},
];

const ids = () => LICENSES.map((license) => license.id);

/** The license with this identifier, ignoring case, or undefined. */
export function findLicense(id: string): License | undefined {
	const wanted = id.trim().toLowerCase();
	return LICENSES.find((license) => license.id.toLowerCase() === wanted);
}

/** The license from --license. An identifier Bartleby has no text for is an error. */
export function licenseFromFlag(value: string): License {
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

/** The project's saved license, or undefined if it has none. */
export function savedLicense(config: ProjectConfig): License | undefined {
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
