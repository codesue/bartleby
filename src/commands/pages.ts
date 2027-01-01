// The next steps for a project's Pages workflow, which init, add site,
// and add docs print. Only an address that ends in github.io is sure to be on
// GitHub Pages, because a site there can have a domain of its own. For any
// other address, the steps cover another host too.
import path from "node:path";
import { type ProjectConfig, textSetting } from "../config.js";
import type { Context } from "../context.js";
import { exists, PAGE_FILE, readIfExists } from "../files.js";
import { isPagesAddress, pagesAddress } from "../github.js";
import { siteUrl } from "../inputs.js";
import { report } from "../messages.js";
import { type Outcome, wroteNewFile } from "../plan.js";
import type { Step } from "../steps.js";
import {
	ACTIONS_LOCKFILE,
	locksWorkflow,
	PAGES_WORKFLOW,
} from "../workflows.js";
import { lockStep } from "./lock.js";

/**
 * True when the plan wrote the Pages workflow where there was none, so the
 * repository's Pages settings might still need changing.
 */
export function wroteNewWorkflow(outcomes: Outcome[], root: string): boolean {
	return wroteNewFile(outcomes, path.join(root, PAGES_WORKFLOW));
}

/**
 * True when the project already has a page and an address, and no Pages
 * workflow, so someone deleted the workflow because the site is on another
 * host. A github.io address always needs the workflow. `address` is the one
 * the command is about to save.
 */
export async function deletedWorkflow(
	config: ProjectConfig,
	address: string,
	root: string,
): Promise<boolean> {
	if (isPagesAddress(address)) return false;
	if (textSetting(config, "site_url") === undefined) return false;
	if (!(await exists(path.join(root, PAGE_FILE)))) return false;
	return !(await exists(path.join(root, PAGES_WORKFLOW)));
}

/** Reports that the command left the workflow out, or would in a dry run. */
export function reportLeftOut(dryRun: boolean, ctx: Context): void {
	const lines = dryRun ? report.dryRun : report.done;
	ctx.stdout.write(`${lines.leftOutWorkflow(PAGES_WORKFLOW)}\n`);
}

/** How to get a deleted workflow back. Undefined for a repository that isn't on GitHub. */
export function restoreStep(repository: string): Step | undefined {
	const address = pagesAddress(repository);
	if (address === undefined) return undefined;
	return report.restoreWorkflow(address);
}

/**
 * The domain to set for this repository's GitHub Pages site. Undefined for a
 * github.io address, and for one with a path, such as
 * https://example.com/lantern/, whose domain belongs to the owner's site.
 */
function customDomain(address: string): string | undefined {
	if (isPagesAddress(address)) return undefined;
	const { hostname, pathname } = new URL(address);
	return pathname === "/" ? hostname : undefined;
}

/**
 * True when `address` replaces another one in bartleby.toml. A slash at the end
 * doesn't count, and a saved value that isn't an address does.
 */
function addressChanged(config: ProjectConfig, address: string): boolean {
	const before = textSetting(config, "site_url");
	if (before === undefined) return false;
	if (!URL.canParse(before)) return true;
	return siteUrl(before) !== address;
}

/** The steps for a site whose address changed in a project that has the workflow. */
async function movedSteps(
	address: string,
	root: string,
): Promise<(Step | undefined)[]> {
	const domain = customDomain(address);
	const lockfile = await readIfExists(
		path.join(root, ACTIONS_LOCKFILE),
		ACTIONS_LOCKFILE,
	);
	const isLocked =
		lockfile !== undefined && locksWorkflow(lockfile, PAGES_WORKFLOW);
	return [
		domain ? report.setDomain(domain) : undefined,
		report.movedHost(PAGES_WORKFLOW),
		isLocked ? report.unlockWorkflow(ACTIONS_LOCKFILE) : undefined,
	];
}

/**
 * After a command writes the page: how to delete the Pages workflow if the site
 * at `address` might be on another host, then how to lock the actions in the
 * workflows if the project is on GitHub.
 */
export async function workflowSteps(
	address: string,
	isOnGithub: boolean,
	outcomes: Outcome[],
	root: string,
): Promise<(Step | undefined)[]> {
	const steps: (Step | undefined)[] = [];
	if (wroteNewWorkflow(outcomes, root) && !isPagesAddress(address))
		steps.push(report.otherHost(PAGES_WORKFLOW));
	if (isOnGithub) steps.push(await lockStep(outcomes, root));
	return steps;
}

/**
 * After workflowSteps: how to publish the site at `address`. `config` has the
 * settings from before the command. `isReleased` is false for a new project
 * with no changelog.
 */
export async function publishSteps(
	config: ProjectConfig,
	address: string,
	outcomes: Outcome[],
	root: string,
	isReleased = true,
): Promise<(Step | undefined)[]> {
	const onPages = isPagesAddress(address);
	if (wroteNewWorkflow(outcomes, root)) {
		const domain = customDomain(address);
		if (isReleased) return [report.pagesNext(onPages, domain)];
		return [report.publishFromMain(onPages, domain)];
	}
	if (onPages || !addressChanged(config, address)) return [];
	if (!(await exists(path.join(root, PAGES_WORKFLOW)))) return [];
	return movedSteps(address, root);
}
