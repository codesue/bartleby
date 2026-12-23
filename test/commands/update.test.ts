import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import { packageVersion } from "../../src/paths.js";
import { cli, FakePrompter, snapshotTree, tempDir } from "../helpers.js";

const WORKFLOW = ".github/workflows/pages.yml";

/** The range the running Bartleby writes, such as ^0.3.0. */
const RANGE = `^${packageVersion().split(".").slice(0, 2).join(".")}.0`;

const read = (dir: string, file: string) =>
	readFile(path.join(dir, file), "utf8");

async function write(dir: string, files: Record<string, string>) {
	for (const [file, text] of Object.entries(files)) {
		await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
		await writeFile(path.join(dir, file), text);
	}
}

/** A project made with new, then changed to run Bartleby `runs` in its Pages workflow. */
async function project(runs: string) {
	const cwd = await tempDir();
	const flags = {
		name: "Demo",
		tagline: "Does a thing.",
		summary: "It does the thing for you.",
		author: "Suzen Fylke",
		"author-website": "https://suzenfylke.com",
		url: "https://suzenfylke.com/demo/",
		initial: "D",
		accent: "teal",
		registries: "npm",
	};
	const args = Object.entries(flags).flatMap(([k, v]) => [`--${k}`, v]);
	await cli(["new", ".", ...args], { cwd });
	const workflow = await read(cwd, WORKFLOW);
	await write(cwd, { [WORKFLOW]: workflow.replaceAll(RANGE, runs) });
	return cwd;
}

describe("bartleby update", () => {
	it("sets the range in an edited workflow, and says what changed since", async () => {
		const cwd = await project("^0.1.0");
		const mine = `${await read(cwd, WORKFLOW)}# Mine.\n`;
		await write(cwd, { [WORKFLOW]: mine });
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain(
			`Updated ${WORKFLOW} (runs Bartleby ${RANGE})\n`,
		);
		expect(result.stdout).toMatch(
			/\nNext, check what changed in Bartleby since 0\.1\.0, in case something needs your input:\n {2}https:.*\nTo preview the page, run bartleby build site and open _site\/index\.html\.\nTo get a fresh copy of a part, .*\n$/,
		);
		expect(await read(cwd, WORKFLOW)).toBe(mine.replaceAll("^0.1.0", RANGE));
	});

	it("changes nothing in a project that's up to date", async () => {
		const cwd = await project(RANGE);
		const before = await snapshotTree(cwd);
		const result = await cli(["update"], { cwd });
		expect(await snapshotTree(cwd)).toEqual(before);
		expect(result.stdout).toMatch(/^(Left \S+ as it is \(no changes\)\n)+$/);
	});

	it("with --force, replaces Bartleby's files, but not yours or ones you removed", async () => {
		const cwd = await tempDir();
		const yours = {
			"README.md": "# Mine\n",
			"CHANGELOG.md": "# Mine\n",
			LICENSE: "Mine\n",
		};
		await write(cwd, {
			...yours,
			"RELEASING.md": "# Mine\n",
			"styles/bartleby.css": "/* old */\n",
		});
		const result = await cli(["update", "--force"], { cwd });
		expect(result.stdout).toMatch(
			/^Replaced RELEASING\.md .*\nReplaced styles\/bartleby\.css .*\nNext, check what changed in Bartleby, in case/,
		);
		const files = await snapshotTree(cwd);
		expect([...files.keys()].sort()).toEqual(
			[...Object.keys(yours), "RELEASING.md", "styles/bartleby.css"].sort(),
		);
		for (const [file, text] of Object.entries(yours))
			expect(await read(cwd, file)).toBe(text);
	});

	it("asks for a setting the page needs, and leaves the saved ones as they are", async () => {
		const cwd = await project(RANGE);
		const toml = (await read(cwd, "bartleby.toml"))
			.replace(/^author_website = .*\n/m, "")
			.replace("suzenfylke.com/demo/", "suzenfylke.com/demo");
		await write(cwd, { "bartleby.toml": toml });
		const prompter = new FakePrompter({
			"--author-website": "https://example.com",
		});
		const result = await cli(["update"], { cwd, prompter });
		expect(prompter.asked).toEqual(["--author-website"]);
		expect(result.stdout).toContain(
			"Updated bartleby.toml (saves author_website)\n",
		);
		expect(parse(await read(cwd, "bartleby.toml"))).toMatchObject({
			author_website: "https://example.com",
			url: "https://suzenfylke.com/demo",
		});
	});

	it("outside a terminal, explains a missing setting and changes nothing", async () => {
		const cwd = await project("^0.1.0");
		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, { "bartleby.toml": toml.replace(/^url = .*\n/m, "") });
		const before = await snapshotTree(cwd);
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toMatch(
			/^Could not update the project: bartleby\.toml has no url: the project page needs it, and Bartleby only asks/,
		);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("stops when the project runs a later Bartleby", async () => {
		const cwd = await project("^99.0.0");
		const before = await snapshotTree(cwd);
		const result = await cli(["update", "--force"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"its Pages workflow runs a later version, ^99.0.0.\nInstall the newest Bartleby",
		);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it.each(["0.1.0", "latest"])(
		"leaves a workflow that runs Bartleby %s as it is",
		async (runs) => {
			const cwd = await project(runs);
			const before = await read(cwd, WORKFLOW);
			const result = await cli(["update"], { cwd });
			expect(result.stdout).toContain(
				`Left ${WORKFLOW} as it is (it runs Bartleby ${runs}, not a version range)\n`,
			);
			expect(await read(cwd, WORKFLOW)).toBe(before);
		},
	);

	it("explains a folder with nothing to update", async () => {
		const cwd = await tempDir();
		await write(cwd, { "README.md": "# Mine\n" });
		const result = await cli(["update"], { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			"that folder has no files that Bartleby updates",
		);
	});
});
