// Keeps docs/settings.md in step with the settings in bartleby.toml.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type {
	BooleanSetting,
	ListSetting,
	TextSetting,
} from "../../src/config.js";
import { updateConfig } from "../../src/config.js";
import { FILE_WARNINGS, SITE_WARNINGS } from "../../src/ignored.js";
import { packageRoot } from "../../src/paths.js";

/** Every setting. TypeScript fails when one is missing here, or isn't a setting. */
const SETTINGS: Record<TextSetting | ListSetting | BooleanSetting, true> = {
	name: true,
	tagline: true,
	summary: true,
	author: true,
	author_website: true,
	initial: true,
	accent: true,
	license: true,
	version: true,
	repository: true,
	site_url: true,
	docs_directory: true,
	styles_directory: true,
	icons_directory: true,
	social_preview_directory: true,
	retired_on: true,
	final_release: true,
	alternative: true,
	alternative_url: true,
	registries: true,
	topics: true,
	install_globally: true,
	ignored_warnings: true,
};

describe("docs/settings.md", () => {
	it("lists every setting once, and no others", async () => {
		const guide = await readFile(`${packageRoot}/docs/settings.md`, "utf8");
		const listed = [...guide.matchAll(/^\| `(\w+)` \|/gm)].map(
			([, name]) => name,
		);
		expect(listed.sort()).toEqual(Object.keys(SETTINGS).sort());
	});

	it("lists every warning you can ignore once, and no others", async () => {
		const guide = await readFile(`${packageRoot}/docs/settings.md`, "utf8");
		// Unlike a setting, a warning's name has a hyphen in it.
		const listed = [...guide.matchAll(/^\| `([a-z]+(?:-[a-z]+)+)` \|/gm)].map(
			([, name]) => name,
		);
		expect(listed.sort()).toEqual([...FILE_WARNINGS, ...SITE_WARNINGS].sort());
	});

	it("has the section that a new bartleby.toml links to", async () => {
		const { contents } = updateConfig({ raw: {} }, { name: "Lantern" });
		const settings = await readFile(`${packageRoot}/bartleby.toml`, "utf8");
		const site = /^site_url = "(.+)"$/m.exec(settings)?.[1];
		expect(contents).toContain(`\n# ${site}docs/settings/#change-a-setting\n`);
		const guide = await readFile(`${packageRoot}/docs/settings.md`, "utf8");
		expect(guide).toContain("\n## Change a setting\n");
	});
});
