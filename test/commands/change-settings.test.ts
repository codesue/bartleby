// How init and the add commands change a saved setting: bartleby.toml and the
// files that use it change together, or not at all.
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { cli, FakePrompter, snapshotTree } from "../helpers.js";
import { project, read, write } from "../project.js";

const PUBLISH = ".github/workflows/publish.yml";
const DEPENDABOT = ".github/dependabot.yml";
const BUG = ".github/ISSUE_TEMPLATE/bug.md";
const NEW_TAGLINE = ["add", "readme", "--tagline", "Does two things."];
const BOTH_REGISTRIES = ["add", "github", "--registries", "npm,pypi"];

/** Changes a file in the project, and fails if there's nothing to change. */
async function edit(cwd: string, file: string, from: string, to: string) {
	const text = await read(cwd, file);
	expect(text).toContain(from);
	await write(cwd, { [file]: text.replaceAll(from, to) });
}

/** Someone who gives the same answer about each file. */
function answers(
	answer: "yes" | "no",
	exceptions: Record<string, string> = {},
) {
	const prompter = new FakePrompter({ "--topics": "" });
	prompter.choose = async ({ message }) => {
		const [file = ""] = message.split(" ");
		prompter.asked.push(file);
		return exceptions[file] ?? answer;
	};
	return prompter;
}

describe("changing a saved setting", () => {
	it("updates the files that use it, when nobody has edited them", async () => {
		const cwd = await project();
		const dryRun = await cli([...BOTH_REGISTRIES, "--dry-run"], { cwd });
		expect(dryRun.stdout).toContain(`Would replace ${PUBLISH}`);
		const result = await cli(BOTH_REGISTRIES, { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain(`Replaced ${DEPENDABOT}`);
		expect(result.stdout).toContain(`Replaced ${PUBLISH}`);
		expect(await read(cwd, PUBLISH)).toContain("pypa/gh-action-pypi-publish");
		expect(await read(cwd, "bartleby.toml")).toContain(
			'registries = [ "npm", "pypi" ]',
		);
	});

	it("doesn't count a newer action or an earlier year as an edit", async () => {
		const cwd = await project();
		await edit(cwd, PUBLISH, "actions/checkout@v", "actions/checkout@v9");
		await edit(cwd, "README.md", "Copyright © 2026", "Copyright © 2024");
		const moved = /actions\/checkout@v9\S+/.exec(await read(cwd, PUBLISH))?.[0];

		expect((await cli(BOTH_REGISTRIES, { cwd })).code).toBe(0);
		const workflow = await read(cwd, PUBLISH);
		expect(workflow.match(/actions\/checkout@\S+/g)).toEqual([moved, moved]);

		expect((await cli(NEW_TAGLINE, { cwd })).code).toBe(0);
		const readme = await read(cwd, "README.md");
		expect(readme).toContain("Does two things.");
		expect(readme).toContain("Copyright © 2024 Suzen Fylke");
	});

	it("writes nothing when a file that uses it has edits, and prints what to do", async () => {
		const cwd = await project();
		await edit(cwd, PUBLISH, "npm ci", "npm ci --ignore-scripts");
		await write(cwd, { [BUG]: "Mine.\n" });
		const before = await snapshotTree(cwd);
		const error = [
			`Could not change registries: replacing ${PUBLISH} could lose your edits.`,
			`Nothing was written. To keep your edits, change ${DEPENDABOT}, ${PUBLISH}, and bartleby.toml by hand.`,
			`Or run the command again with --force, which discards everything you wrote in ${BUG} and ${PUBLISH}.`,
			"",
		].join("\n");
		for (const flags of [[], ["--dry-run"]]) {
			const result = await cli([...BOTH_REGISTRIES, ...flags], { cwd });
			expect(result).toEqual({ code: 1, stdout: "", stderr: error });
			expect(await snapshotTree(cwd)).toEqual(before);
		}

		const forced = await cli([...BOTH_REGISTRIES, "--force"], { cwd });
		expect(forced.code).toBe(0);
		expect(await read(cwd, PUBLISH)).not.toContain("--ignore-scripts");
	});

	it("skips a file with edits that doesn't use it", async () => {
		const cwd = await project();
		await write(cwd, { [BUG]: "Mine.\n" });
		const result = await cli(BOTH_REGISTRIES, { cwd });
		expect(result.code).toBe(0);
		expect(result.stdout).toContain(`Skipped ${BUG}`);
		expect(result.stdout).toContain(`Replaced ${PUBLISH}`);
	});

	it("covers every file that init adds", async () => {
		const cwd = await project();
		const command = ["init", "--add", "readme,changelog,site"];
		const flags = [...command, "--name", "Wick"];
		await edit(
			cwd,
			"CHANGELOG.md",
			"## Unreleased\n",
			"## Unreleased\n\n- A.\n",
		);
		const stopped = await cli(flags, { cwd });
		expect(stopped.code).toBe(1);
		expect(stopped.stderr).toContain(
			"change README.md, CHANGELOG.md, RELEASING.md, site/index.md, and bartleby.toml by hand.",
		);
		await edit(
			cwd,
			"CHANGELOG.md",
			"## Unreleased\n\n- A.\n",
			"## Unreleased\n",
		);
		expect((await cli(flags, { cwd })).code).toBe(0);
		for (const file of ["README.md", "site/index.md", "bartleby.toml"])
			expect(await read(cwd, file)).toContain("Wick");
	});

	it("stops at a file of your own that the project now needs from Bartleby", async () => {
		const cwd = await project();
		await rm(path.join(cwd, PUBLISH));
		await cli(["add", "github", "--registries", "none"], { cwd });
		await write(cwd, { [PUBLISH]: "name: mine\n" });
		const result = await cli(BOTH_REGISTRIES, { cwd });
		expect(result.code).toBe(1);
		expect(result.stderr).toContain(
			`replacing ${PUBLISH} could lose your edits`,
		);
	});

	it("asks you to delete a file that the project won't need", async () => {
		const cwd = await project();
		const command = ["add", "github", "--registries", "none"];
		const before = await snapshotTree(cwd);
		for (const [flags, prompter] of [
			[[], undefined],
			[["--force"], undefined],
			[[], answers("yes")],
		] as const) {
			const result = await cli([...command, ...flags], { cwd, prompter });
			expect(result).toEqual({
				code: 1,
				stdout: "",
				stderr: `Could not change registries: the project wouldn't need ${PUBLISH} anymore, and Bartleby never deletes a file.\nNothing was written. Delete ${PUBLISH}, then run the command again.\n`,
			});
			expect(await snapshotTree(cwd)).toEqual(before);
		}
		await rm(path.join(cwd, PUBLISH));
		expect((await cli(command, { cwd })).code).toBe(0);
		expect(await read(cwd, "bartleby.toml")).toContain("registries = []");
	});

	it.each([
		["has no value yet", /^tagline = .*\n/m, ""],
		[
			"already has the new value",
			/^tagline = .*$/m,
			'tagline = "Does two things."',
		],
	])(
		"skips the files when the setting %s",
		async (_name, line, replacement) => {
			const cwd = await project();
			const settings = await read(cwd, "bartleby.toml");
			await write(cwd, {
				"bartleby.toml": settings.replace(line, replacement),
			});
			const result = await cli(NEW_TAGLINE, { cwd });
			expect(result.code).toBe(0);
			expect(result.stdout).toContain("Skipped README.md");
			expect(await read(cwd, "bartleby.toml")).toContain("Does two things.");
		},
	);

	it("replaces a saved value that Bartleby can't use", async () => {
		const cwd = await project();
		await edit(cwd, "bartleby.toml", 'accent = "teal"', 'accent = "nope"');
		const result = await cli(["add", "icon", "--accent", "moss"], { cwd });
		expect(result.code).toBe(0);
		expect(await read(cwd, "bartleby.toml")).toContain('accent = "moss"');
	});
});

describe("changing a saved setting in a terminal", () => {
	it("asks about each file, and warns only about losing edits", async () => {
		const cwd = await project();
		const prompter = answers("yes");
		const result = await cli(NEW_TAGLINE, { cwd, prompter });
		expect(prompter.asked).toEqual(["README.md"]);
		// Without a git repository, it would warn about a README with edits.
		expect(result.stderr).toBe("");
		expect(await read(cwd, "README.md")).toContain("Does two things.");
	});

	it("writes nothing if you keep a file that uses it, and asks nothing more", async () => {
		const cwd = await project();
		const before = await snapshotTree(cwd);
		const prompter = answers("no");
		const result = await cli(BOTH_REGISTRIES, { cwd, prompter });
		expect(result).toEqual({
			code: 0,
			stdout: `Nothing was written, because changing the registries also changes ${DEPENDABOT}, which you kept.\n`,
			stderr: "",
		});
		expect(prompter.asked).toEqual(["--topics", DEPENDABOT]);
		expect(await snapshotTree(cwd)).toEqual(before);
	});

	it("prints how to keep your edits, if the file you keep has any", async () => {
		const cwd = await project();
		await edit(cwd, PUBLISH, "npm ci", "npm ci --ignore-scripts");
		const prompter = answers("yes", { [PUBLISH]: "no" });
		const result = await cli(BOTH_REGISTRIES, { cwd, prompter });
		expect(result.stdout).toBe(
			`Nothing was written, because changing the registries also changes ${PUBLISH}, which you kept. To keep your edits, change ${DEPENDABOT}, ${PUBLISH}, and bartleby.toml by hand.\n`,
		);
	});

	it("goes on if you keep a file that doesn't use it", async () => {
		const cwd = await project();
		await write(cwd, { [BUG]: "Mine.\n" });
		const prompter = answers("yes", { [BUG]: "no" });
		const result = await cli(BOTH_REGISTRIES, { cwd, prompter });
		expect(result.stdout).toContain(`Skipped ${BUG} (you chose to keep it)`);
		expect(result.stdout).toContain(`Replaced ${PUBLISH}`);
		expect(await read(cwd, "bartleby.toml")).toContain("pypi");
	});
});

describe("a write that fails while a setting changes", () => {
	it("leaves the old settings, so running the command again finishes", async () => {
		const cwd = await project();
		// Something is in the way of the copy that would take the file's place.
		const inTheWay = path.join(cwd, `${PUBLISH}.bartleby-tmp`);
		await mkdir(inTheWay);
		const settings = await read(cwd, "bartleby.toml");
		const failed = await cli(BOTH_REGISTRIES, { cwd });
		expect(failed.code).toBe(1);
		expect(failed.stderr).toContain(
			`The command stopped partway, after it changed ${DEPENDABOT}. Fix that, then run the same command again to finish.`,
		);
		expect(await read(cwd, "bartleby.toml")).toBe(settings);

		await rm(inTheWay, { recursive: true });
		const again = await cli(BOTH_REGISTRIES, { cwd });
		expect(again.code).toBe(0);
		expect(await read(cwd, PUBLISH)).toContain("pypa/gh-action-pypi-publish");
		expect(await read(cwd, "bartleby.toml")).toContain("pypi");
	});
});
