// Keeps docs/settings.md in step with the settings in bartleby.toml.
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import type {
	BooleanSetting,
	ListSetting,
	TextSetting,
} from "../src/config.js";
import { packageRoot } from "../src/paths.js";

/** Every setting. TypeScript fails when one is missing here, or isn't a setting. */
const SETTINGS: Record<TextSetting | ListSetting | BooleanSetting, true> = {
	name: true,
	tagline: true,
	summary: true,
	author: true,
	author_website: true,
	author_blog: true,
	initial: true,
	accent: true,
	license: true,
	version: true,
	repository: true,
	page_url: true,
	docs_directory: true,
	styles_directory: true,
	icons_directory: true,
	retired_on: true,
	final_release: true,
	alternative: true,
	alternative_url: true,
	registries: true,
	topics: true,
	install_globally: true,
};

describe("docs/settings.md", () => {
	it("lists every setting once, and no others", async () => {
		const guide = await readFile(`${packageRoot}/docs/settings.md`, "utf8");
		const listed = [...guide.matchAll(/^\| `(\w+)` \|/gm)].map(
			([, name]) => name,
		);
		expect(listed.sort()).toEqual(Object.keys(SETTINGS).sort());
	});
});
