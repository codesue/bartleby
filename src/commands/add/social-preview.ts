import path from "node:path";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { offeredDetails, type ProjectDetails } from "../../details.js";
import { loadCharter } from "../../icon.js";
import type { NamedWarning } from "../../ignored.js";
import {
	checkMissing,
	directoryValue,
	lineFlag,
	type Needs,
	projectOffers,
	siteUrlFlag,
	siteUrlValue,
} from "../../inputs.js";
import {
	contrastFixes,
	report,
	taglineFixes,
	warnings,
} from "../../messages.js";
import {
	Plan,
	runAddPlan,
	type WriteOptions,
	wroteNewFile,
} from "../../plan.js";
import {
	drawSocialPreview,
	missingCharacters,
	SOCIAL_PREVIEW,
	type SocialPreviewText,
	shownAddress,
} from "../../social-preview.js";
import { printSteps } from "../../steps.js";
import { type Accent, darkColors } from "../../tokens.js";
import { warnReadmeMismatch } from "../readme-mismatch.js";
import { detailsStep } from "../repository.js";
import { checkIconFlags, chooseAccent, warnLowContrast } from "./icon.js";
import { nameValue, taglineValue } from "./readme.js";
import { longTaglineWarning } from "./site.js";

interface SocialPreviewFlags {
	name?: string;
	tagline?: string;
	siteUrl?: string;
	accent?: string;
}

export interface AddSocialPreviewOptions
	extends SocialPreviewFlags,
		WriteOptions {
	out?: string;
}

/** What the social preview shows, and the accent for its address. */
export interface SocialPreview {
	name: string;
	tagline: string;
	siteUrl: string;
	accent: Accent;
}

/** The text on the picture. */
function previewText(preview: SocialPreview): SocialPreviewText {
	const { name, tagline, siteUrl } = preview;
	return { name, tagline, address: shownAddress(siteUrl) };
}

/**
 * The warnings about a tagline that the picture cuts short, and about any
 * characters Charter doesn't have, which are left out. `taglineFix` is one of
 * taglineFixes.
 */
export async function socialPreviewWarnings(
	preview: SocialPreview,
	taglineFix: string,
): Promise<NamedWarning[]> {
	const found: NamedWarning[] = [];
	const { name, tagline, address } = previewText(preview);
	const longTagline = await longTaglineWarning(tagline, taglineFix);
	if (longTagline) found.push({ name: "long-tagline", text: longTagline });
	const charter = await loadCharter();
	const missing = missingCharacters(charter, [name, tagline, address]);
	if (missing.length > 0) {
		const text = warnings.charactersLeftOut(SOCIAL_PREVIEW.file, missing);
		found.push({ name: "missing-characters", text });
	}
	return found;
}

/** Plans social-preview.png in `directory`. */
export async function planSocialPreview(
	plan: Plan,
	directory: string,
	preview: SocialPreview,
): Promise<Plan> {
	const colors = await darkColors();
	// A custom accent's links use ink on the page, so they do here too.
	const link = colors.links.get(preview.accent.setting) ?? colors.ink;
	const png = drawSocialPreview(await loadCharter(), previewText(preview), {
		...colors,
		link,
	});
	return plan.write(path.join(directory, SOCIAL_PREVIEW.file), png);
}

/** Fails on a flag the command can't use, so nothing is asked first. */
async function checkFlags(flags: SocialPreviewFlags): Promise<void> {
	if (flags.name !== undefined) lineFlag("--name", flags.name);
	if (flags.tagline !== undefined) lineFlag("--tagline", flags.tagline);
	if (flags.siteUrl !== undefined) siteUrlFlag(flags.siteUrl);
	await checkIconFlags({ accent: flags.accent });
}

/** The values a social preview needs. */
function socialPreviewNeeds(
	flags: SocialPreviewFlags,
	config: ProjectConfig,
): Needs {
	return {
		"--name": flags.name ?? textSetting(config, "name"),
		"--tagline": flags.tagline ?? textSetting(config, "tagline"),
		"--site-url": flags.siteUrl ?? textSetting(config, "site_url"),
		"--accent": flags.accent ?? textSetting(config, "accent"),
	};
}

/** The values, asking for any that weren't passed or saved. Warns about an --accent that makes the icon's letter hard to read, when Bartleby can't ask about it. */
async function socialPreviewValues(
	options: AddSocialPreviewOptions,
	config: ProjectConfig,
	details: ProjectDetails,
	ctx: Context,
): Promise<SocialPreview> {
	const name = await nameValue(options.name, config, ctx.cwd, ctx, details);
	const tagline = await taglineValue(options.tagline, config, ctx, details);
	const siteUrl = await siteUrlValue(options.siteUrl, config, ctx);
	const { accent } = await chooseAccent(options.accent, config, ctx);
	if (options.accent !== undefined && !ctx.prompter.interactive) {
		const fix = options.dryRun
			? contrastFixes.flag
			: contrastFixes.setting(CONFIG_FILE);
		warnLowContrast(accent, fix, ctx);
	}
	return { name, tagline, siteUrl, accent };
}

/**
 * Writes the social preview for a site that Bartleby doesn't build, and saves
 * what it shows, and where it is, in bartleby.toml so running it again asks
 * nothing. After the first time, says how to add the picture to a page.
 */
export async function addSocialPreview(
	options: AddSocialPreviewOptions,
	ctx: Context,
) {
	const config = await readProjectConfig(ctx.cwd);
	// Check the flags before asking anything.
	await checkFlags(options);
	const details = await offeredDetails(ctx.cwd);
	await checkMissing(
		socialPreviewNeeds(options, config),
		ctx,
		projectOffers(options, config, ctx.cwd, details),
	);
	const directory = await directoryValue(
		"social_preview_directory",
		options.out,
		config,
		ctx.cwd,
		"images",
	);
	const preview = await socialPreviewValues(options, config, details, ctx);
	const fix = options.dryRun
		? taglineFixes.dryRun
		: taglineFixes.replacePicture(CONFIG_FILE);
	for (const { text } of await socialPreviewWarnings(preview, fix))
		ctx.stderr.write(`${text}\n`);

	const { name, tagline, siteUrl, accent } = preview;
	const saved = { name, tagline, site_url: siteUrl };
	const settings = updateConfig(config, {
		...saved,
		accent: accent.setting,
		social_preview_directory: directory,
	});
	const plan = await planSocialPreview(new Plan(ctx.cwd), directory, preview);
	plan.update(CONFIG_FILE, settings.contents, settings.changed);
	const outcomes = await runAddPlan(plan, options, ctx);
	await warnReadmeMismatch(config, saved, outcomes, options, ctx);
	if (options.dryRun) return;

	const file = path.resolve(ctx.cwd, directory, SOCIAL_PREVIEW.file);
	const isNew = wroteNewFile(outcomes, file);
	const github = await detailsStep(
		config,
		saved,
		settings.changed,
		isNew ? "Then" : "Next",
		ctx.cwd,
	);
	printSteps([isNew ? report.usePicture : undefined, github], ctx);
}
