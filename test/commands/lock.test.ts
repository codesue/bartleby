// The step to lock the actions in a project's workflows, or to
// update the lockfile. new, init, add github, add site, and update print it.
import { rm } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { report } from "../../src/messages.js";
import { cli, tempDir } from "../helpers.js";
import { project, read, WORKFLOW, write } from "../project.js";

const PUBLISH = ".github/workflows/publish.yml";
const LOCK = report.lockActions().text;
const UPDATE = report.updateLockfile().text;

/** Locks the actions in both workflows, as gh actions-lock does: v7 becomes v7.0.1, and the lockfile lists it. */
async function lock(cwd: string) {
	const lines = ["version: 'v0.0.3'", "workflows:"];
	for (const workflow of [WORKFLOW, PUBLISH]) {
		const text = (await read(cwd, workflow)).replaceAll(
			/(uses: \S+@v\d+)$/gm,
			"$1.0.1",
		);
		await write(cwd, { [workflow]: text });
		lines.push(`    '${workflow}':`);
		for (const [, action] of text.matchAll(/uses: (\S+)/g))
			lines.push(`        - '${action}'`);
	}
	lines.push("dependencies:", "");
	await write(cwd, { ".github/workflows/actions.lock": lines.join("\n") });
}

describe("the step for locking actions", () => {
	it("is printed once, when a workflow is new", async () => {
		const cwd = await tempDir();
		const args = ["--repository", "https://github.com/codesue/demo"];
		const init = ["init", "--add", "github", "--registries", "npm", ...args];
		expect((await cli(init, { cwd })).stdout).toContain(`\n\n${LOCK}\n`);

		await write(cwd, { [PUBLISH]: "# Mine.\n" });
		const again = await cli(["add", "github", "--force"], { cwd });
		expect(again.stdout).toContain(`Replaced ${PUBLISH}`);
		expect(again.stdout).not.toContain("gh actions-lock");
	});

	it("prints a step to update the lockfile when add github replaces the locked versions", async () => {
		const cwd = await project();
		await lock(cwd);
		const result = await cli(["add", "github", "--force"], { cwd });
		expect(result.stdout).toContain(`\n\n${UPDATE}\n  gh actions-lock\n`);
		expect(result.stdout).not.toContain(LOCK);
	});

	it("prints a step to update the lockfile for a new workflow", async () => {
		const cwd = await project();
		await lock(cwd);
		await rm(path.join(cwd, PUBLISH));
		const lockfile = await read(cwd, ".github/workflows/actions.lock");
		const [pagesOnly] = lockfile.split(`    '${PUBLISH}'`);
		await write(cwd, { ".github/workflows/actions.lock": pagesOnly ?? "" });
		const result = await cli(["add", "github"], { cwd });
		expect(result.stdout).toContain(`Wrote ${PUBLISH}\n`);
		expect(result.stdout).toContain(UPDATE);
	});

	it("prints a step to update the lockfile after update only when there's a new action", async () => {
		const cwd = await project();
		await lock(cwd);
		await write(cwd, { [PUBLISH]: `${await read(cwd, PUBLISH)}# Mine.\n` });
		const same = await cli(["update", "--force"], { cwd });
		expect(same.stdout).toContain(`Replaced ${PUBLISH}`);
		expect(same.stdout).not.toContain("gh actions-lock");

		const toml = await read(cwd, "bartleby.toml");
		await write(cwd, {
			"bartleby.toml": toml.replace(
				/^registries = .*$/m,
				'registries = ["npm", "pypi"]',
			),
		});
		const more = await cli(["update", "--force"], { cwd });
		expect(await read(cwd, PUBLISH)).toContain("actions/setup-python@");
		expect(more.stdout).toContain(UPDATE);
	});
});
