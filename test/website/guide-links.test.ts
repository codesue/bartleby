// Checks the links to Bartleby's guides in what Bartleby prints and writes, so
// renaming a guide or a section can't break a link in someone's project.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { docsContents, parseDocsPage } from "../../src/docs.js";
import { readIfExists } from "../../src/files.js";
import * as shared from "../../src/messages/shared.js";
import { packageRoot } from "../../src/paths.js";

const ON_SITE =
	/https:\/\/codesue\.github\.io\/bartleby\/docs\/([\w-]+)\/(?:#([\w-]+))?/g;
const ON_GITHUB =
	/https:\/\/github\.com\/codesue\/bartleby\/blob\/main\/docs\/([\w/-]+\.md)(?:#([\w-]+))?/g;

const read = (file: string) => readFile(path.join(packageRoot, file), "utf8");

/** The code, templates, and bartleby.css, with each guide's address in place of its name in the code. */
async function textWithLinks(): Promise<string> {
	const files = ["assets/bartleby.css"];
	for (const directory of ["src", "templates"]) {
		const entries = await readdir(path.join(packageRoot, directory), {
			recursive: true,
			withFileTypes: true,
		});
		for (const entry of entries) {
			if (!entry.isFile()) continue;
			files.push(
				path.relative(packageRoot, path.join(entry.parentPath, entry.name)),
			);
		}
	}
	let text = (await Promise.all(files.map(read))).join("\n");
	for (const [name, value] of Object.entries(shared)) {
		if (!name.endsWith("_GUIDE")) continue;
		text = `${text.replaceAll(`\${${name}}`, String(value))}\n${value}`;
	}
	return text;
}

/** True if the guide exists, and has the section if there is one. */
async function hasSection(file: string, id?: string): Promise<boolean> {
	const shown = `docs/${file}`;
	const guide = await readIfExists(path.join(packageRoot, shown), shown);
	if (guide === undefined) return false;
	if (id === undefined) return true;
	const { html } = await parseDocsPage(guide, async ({ url }) => url);
	return html.includes(`id="${id}"`);
}

describe("links to Bartleby's guides", () => {
	it("lead to a guide on the docs site, and a section it has", async () => {
		const links = [...(await textWithLinks()).matchAll(ON_SITE)];
		const { groups } = docsContents(await read("docs/index.md"));
		const listed = groups.flatMap(({ pages }) => pages.map(({ file }) => file));
		const broken = [];
		for (const [link, name, id] of links) {
			const file = `${name}.md`;
			if (!listed.includes(file) || !(await hasSection(file, id)))
				broken.push(link);
		}
		expect(broken).toEqual([]);
		// One from the code, with a section, and one from a template.
		const found = links.map(([link]) => link);
		expect(found).toContain(`${shared.SETTINGS_GUIDE}#change-a-setting`);
		expect(found).toContain(`${shared.PUBLISHING_GUIDE}#set-up-npm`);
	});

	it("go to GitHub only for a guide that isn't on the docs site", async () => {
		const links = [...(await textWithLinks()).matchAll(ON_GITHUB)];
		const broken = [];
		for (const [link, file = "", id] of links) {
			if (!file.startsWith("dev/") || !(await hasSection(file, id)))
				broken.push(link);
		}
		expect(broken).toEqual([]);
		expect(links.map(([link]) => link)).toContain(shared.OTHER_HOSTS_GUIDE);
	});
});
