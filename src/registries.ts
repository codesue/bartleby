// The registries a project publishes to. They decide which ecosystems
// .github/dependabot.yml lists, and later which version files a release bumps.
import path from "node:path";
import { CONFIG_FILE, listSetting, type ProjectConfig } from "./config.js";
import { readIfExists } from "./files.js";
import { errors } from "./messages.js";

export const REGISTRIES = ["npm", "pypi"] as const;
export type Registry = (typeof REGISTRIES)[number];

/** How each registry is shown in questions. */
export const REGISTRY_LABELS: Record<
	Registry,
	{ label: string; hint: string }
> = {
	npm: { label: "npm", hint: "package.json" },
	pypi: { label: "PyPI", hint: "pyproject.toml" },
};

/** Dependabot's name for each registry's ecosystem. */
const ECOSYSTEMS: Record<Registry, string> = { npm: "npm", pypi: "pip" };

/** The ecosystems for .github/dependabot.yml: GitHub Actions always, then one per registry. */
export function ecosystems(registries: readonly Registry[]): string[] {
	return [
		"github-actions",
		...registries.map((registry) => ECOSYSTEMS[registry]),
	];
}

export function isRegistry(value: string): value is Registry {
	return (REGISTRIES as readonly string[]).includes(value);
}

/** Registries in a fixed order, without repeats. */
export function sortRegistries(values: Iterable<Registry>): Registry[] {
	const set = new Set(values);
	return REGISTRIES.filter((registry) => set.has(registry));
}

/** The registries saved in .bartleby.toml, or undefined if none are saved. An unknown one is an error. */
export function savedRegistries(config: ProjectConfig): Registry[] | undefined {
	const saved = listSetting(config, "registries");
	if (saved === undefined) return undefined;
	const unknown = saved.find((name) => !isRegistry(name));
	if (unknown !== undefined)
		throw errors.badSavedValue(
			CONFIG_FILE,
			"registries",
			unknown,
			'a list of "npm" and "pypi", or [] for none',
		);
	return sortRegistries(saved as Registry[]);
}

/** Parses --registries: names separated by commas, or "none". */
export function parseRegistries(value: string): Registry[] {
	const names = value
		.split(",")
		.map((name) => name.trim().toLowerCase())
		.filter(Boolean);
	if (names.length === 1 && names[0] === "none") return [];
	const unknown = names.find((name) => !isRegistry(name));
	if (unknown !== undefined || names.length === 0)
		throw errors.invalidRegistries(value);
	return sortRegistries(names as Registry[]);
}

/**
 * Detects the registries from the project's files: npm for a package.json
 * that isn't private, PyPI for a pyproject.toml with a [project] table.
 */
export async function detectRegistries(folder: string): Promise<Registry[]> {
	const found: Registry[] = [];

	const manifest = await readIfExists(
		path.join(folder, "package.json"),
		"package.json",
	);
	if (manifest !== undefined) {
		let parsed: unknown;
		try {
			parsed = JSON.parse(manifest);
		} catch (error) {
			throw errors.badPackageJson(
				"package.json",
				error instanceof Error ? error.message : String(error),
			);
		}
		const isPrivate =
			typeof parsed === "object" &&
			parsed !== null &&
			(parsed as { private?: unknown }).private === true;
		if (!isPrivate) found.push("npm");
	}

	const pyproject = await readIfExists(
		path.join(folder, "pyproject.toml"),
		"pyproject.toml",
	);
	if (pyproject !== undefined && /^\s*\[project\]\s*(?:#.*)?$/m.test(pyproject))
		found.push("pypi");

	return found;
}
