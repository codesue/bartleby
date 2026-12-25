// The next step for the actions in a project's workflows, which new, init,
// add github, add site, and update print: lock them with GitHub's extension
// for the gh CLI, or update a lockfile that no longer matches. Bartleby reads
// the lockfile, and never writes it or runs gh.
import path from "node:path";
import { readIfExists } from "../files.js";
import { report } from "../messages.js";
import type { Outcome } from "../plan.js";
import type { Step } from "../steps.js";
import {
	ACTIONS_LOCKFILE,
	locksActions,
	PAGES_WORKFLOW,
	PUBLISH_WORKFLOW,
} from "../workflows.js";

/**
 * The step for a project with no lockfile when a command wrote a new workflow,
 * or for one with a lockfile when a command wrote an action that isn't in it.
 * Otherwise undefined.
 */
export async function lockStep(
	outcomes: Outcome[],
	root: string,
): Promise<Step | undefined> {
	const lockfile = await readIfExists(
		path.join(root, ACTIONS_LOCKFILE),
		ACTIONS_LOCKFILE,
	);
	for (const workflow of [PAGES_WORKFLOW, PUBLISH_WORKFLOW]) {
		const file = path.join(root, workflow);
		const outcome = outcomes.find((outcome) => outcome.file.path === file);
		if (!outcome) continue;
		const isNew = outcome.status === "new";
		if (lockfile === undefined) {
			if (isNew) return report.lockActions();
			continue;
		}
		// update also edits pages.yml, but changes only the version of Bartleby.
		if (!isNew && outcome.status !== "replace") continue;
		const text = String(outcome.file.contents);
		if (!locksActions(lockfile, workflow, text)) return report.updateLockfile();
	}
	return undefined;
}
