import path from "node:path";
import type { Font } from "opentype.js";
import {
	CONFIG_FILE,
	type ProjectConfig,
	readProjectConfig,
	textSetting,
	updateConfig,
} from "../../config.js";
import type { Context } from "../../context.js";
import { likelyInitial, likelyName } from "../../details.js";
import { drawIcon, loadCharter, toInitial } from "../../icon.js";
import {
	checkMissing,
	directoryValue,
	type Needs,
	projectOffers,
} from "../../inputs.js";
import {
	answerProblems,
	contrastFixes,
	errors,
	listWords,
	questions,
	warnings,
} from "../../messages.js";
import { Plan, runAddPlan, type WriteOptions } from "../../plan.js";
import {
	type Accent,
	accentTones,
	contrastRatio,
	INK,
	MIN_CONTRAST,
	normalizeHex,
	resolveAccent,
} from "../../tokens.js";

export interface AddIconOptions extends WriteOptions {
	initial?: string;
	accent?: string;
	out?: string;
}

const CUSTOM = "custom";

/** The initial as a capital, or the problem with it. */
function checkInitial(
	font: Font,
	value: string,
): { initial: string } | { problem: "notOneLetter" | "notInCharter" } {
	const initial = toInitial(value);
	if (!initial) return { problem: "notOneLetter" };
	if (!font.hasChar(initial)) return { problem: "notInCharter" };
	return { initial };
}

/** The initial from --initial. */
function initialFlag(font: Font, value: string): string {
	const checked = checkInitial(font, value);
	if ("initial" in checked) return checked.initial;
	if (checked.problem === "notInCharter")
		throw errors.letterNotInFont(toInitial(value) ?? value);
	throw errors.invalidInitial(value);
}

/** The accent from --accent: a name, or a hex color. */
function accentFlag(tones: Map<string, string>, value: string): Accent {
	const accent = resolveAccent(value, tones);
	if (!accent)
		throw errors.invalidAccent(value, listWords([...tones.keys()], "or"));
	return accent;
}

/** Fails on an --initial or --accent that iconValues would turn away, so nothing is asked first. */
export async function checkIconFlags(options: {
	initial?: string;
	accent?: string;
}): Promise<void> {
	if (options.initial !== undefined)
		initialFlag(await loadCharter(), options.initial);
	if (options.accent !== undefined)
		accentFlag(await accentTones(), options.accent);
}

/** The values an icon needs. */
export function iconNeeds(
	options: { initial?: string; accent?: string },
	config: ProjectConfig,
): Needs {
	return {
		"--initial": options.initial ?? textSetting(config, "initial"),
		"--accent": options.accent ?? textSetting(config, "accent"),
	};
}

/**
 * The initial from --initial, then from bartleby.toml, then from a
 * question. A lowercase letter becomes its capital: "b" becomes "B".
 */
async function resolveInitial(
	font: Font,
	flag: string | undefined,
	config: ProjectConfig,
	name: string,
	ctx: Context,
): Promise<string> {
	if (flag !== undefined) return initialFlag(font, flag);
	const saved = textSetting(config, "initial");
	if (saved !== undefined) {
		const checked = checkInitial(font, saved);
		if ("initial" in checked) return checked.initial;
		if (checked.problem === "notInCharter")
			throw errors.letterNotInFont(toInitial(saved) ?? saved);
		throw errors.badSavedValue(
			CONFIG_FILE,
			"initial",
			saved,
			"one letter, such as B",
		);
	}

	const answer = await ctx.prompter.text({
		message: questions.initial,
		flag: "--initial",
		initialValue: (await likelyInitial(name))?.value,
		validate: (value) => {
			const checked = checkInitial(font, value);
			return "problem" in checked ? answerProblems[checked.problem] : undefined;
		},
	});
	const checked = checkInitial(font, answer);
	if ("problem" in checked) throw errors.invalidInitial(answer);
	return checked.initial;
}

/** The accent from --accent, then from bartleby.toml, then from a question. */
export async function chooseAccent(
	flag: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<{ accent: Accent; keptLowContrast: boolean }> {
	const tones = await accentTones();

	const saved = textSetting(config, "accent");
	if (flag === undefined && saved !== undefined) {
		const accent = resolveAccent(saved, tones);
		if (!accent)
			throw errors.badSavedValue(
				CONFIG_FILE,
				"accent",
				saved,
				"an accent name or a hex color",
			);
		return { accent, keptLowContrast: false };
	}

	let accent: Accent;
	if (flag === undefined) accent = await askAccent(tones, ctx);
	else accent = accentFlag(tones, flag);

	// Outside a terminal, the command warns instead.
	if (!ctx.prompter.interactive) return { accent, keptLowContrast: false };
	while (hasLowContrast(accent)) {
		if (await useAnyway(accent, ctx)) return { accent, keptLowContrast: true };
		accent = await askAccent(tones, ctx);
	}
	return { accent, keptLowContrast: false };
}

/** True when the letter would be hard to read on this accent. */
function hasLowContrast(accent: Accent): boolean {
	return contrastRatio(INK, accent.fill) < MIN_CONTRAST;
}

/** Asks whether to use an accent that makes the letter hard to read. */
async function useAnyway({ fill }: Accent, ctx: Context): Promise<boolean> {
	const { no, yes } = questions.lowContrastChoices;
	const answer = await ctx.prompter.choose({
		message: questions.lowContrast(
			fill,
			contrastRatio(INK, fill),
			MIN_CONTRAST,
		),
		options: [
			{ value: "no", label: no },
			{ value: "yes", label: yes },
		],
		initialValue: "no",
	});
	return answer === "yes";
}

/** The warning for a letter that would be hard to read, or undefined if it wouldn't. `fix` is one of contrastFixes. */
export function lowContrastWarning(
	accent: Accent,
	fix: string,
): string | undefined {
	if (!hasLowContrast(accent)) return undefined;
	const ratio = contrastRatio(INK, accent.fill);
	return warnings.lowContrast(accent.fill, ratio, MIN_CONTRAST, fix);
}

/** Warns if the letter would be hard to read. `fix` is one of contrastFixes. */
export function warnLowContrast(
	accent: Accent,
	fix: string,
	ctx: Context,
): void {
	const warning = lowContrastWarning(accent, fix);
	if (warning) ctx.stderr.write(`${warning}\n`);
}

/** The accent from a question: a name, or a hex color. */
async function askAccent(
	tones: Map<string, string>,
	ctx: Context,
): Promise<Accent> {
	const names = [...tones.keys()];
	const choice = await ctx.prompter.select({
		message: questions.accent,
		flag: "--accent",
		options: [
			...names.map((name) => ({ value: name, hint: tones.get(name) })),
			{
				value: CUSTOM,
				label: questions.customAccent,
				hint: questions.customAccentHint,
			},
		],
		initialValue: names[0],
	});
	if (choice !== CUSTOM) {
		const accent = resolveAccent(choice, tones);
		if (accent) return accent;
	}
	const hex = await ctx.prompter.text({
		message: questions.hex,
		flag: "--accent",
		placeholder: questions.hexHint,
		validate: (value) =>
			normalizeHex(value) ? undefined : answerProblems.notHex,
	});
	const accent = resolveAccent(hex, tones);
	if (!accent) throw errors.invalidAccent(hex, listWords(names, "or"));
	return accent;
}

export interface IconValues {
	initial: string;
	accent: Accent;
	/** True when someone was asked about an accent that's hard to read, and kept it. */
	keptLowContrast: boolean;
	font: Font;
}

/**
 * The initial and accent, asking for any that weren't passed or saved. The
 * question about the initial offers the first letter of `name`.
 */
export async function iconValues(
	flags: { initial?: string; accent?: string },
	config: ProjectConfig,
	name: string,
	ctx: Context,
): Promise<IconValues> {
	const font = await loadCharter();
	const initial = await resolveInitial(font, flags.initial, config, name, ctx);
	const chosen = await chooseAccent(flags.accent, config, ctx);
	return { initial, ...chosen, font };
}

/** Plans the three favicon files in `directory`. */
export function planIcon(
	plan: Plan,
	directory: string,
	{ initial, accent, font }: IconValues,
): Plan {
	const icon = drawIcon(font, initial, accent.fill);
	return plan
		.write(path.join(directory, "favicon.svg"), icon.svg)
		.write(path.join(directory, "favicon.png"), icon.faviconPng)
		.write(path.join(directory, "apple-touch-icon.png"), icon.appleTouchPng);
}

/**
 * Writes the favicon files for a project's initial and accent, and saves both,
 * and where the files are, in bartleby.toml so running it again asks nothing.
 */
export async function addIcon(options: AddIconOptions, ctx: Context) {
	const config = await readProjectConfig(ctx.cwd);
	// Check the flags before asking anything.
	await checkIconFlags(options);
	await checkMissing(
		iconNeeds(options, config),
		ctx,
		projectOffers({}, config, ctx.cwd),
	);
	const directory = await directoryValue(
		"icons_directory",
		options.out,
		config,
		ctx.cwd,
		"icons",
	);
	const name = textSetting(config, "name") ?? likelyName(ctx.cwd)?.value ?? "";
	const values = await iconValues(options, config, name, ctx);
	const settings = updateConfig(config, {
		initial: values.initial,
		accent: values.accent.setting,
		icons_directory: directory,
	});
	if (!values.keptLowContrast) {
		// The rerun needs no --out, because bartleby.toml has the directory by
		// then.
		const fix = options.dryRun
			? contrastFixes.flag
			: contrastFixes.replaceIcons("bartleby add icon --accent moss --force");
		warnLowContrast(values.accent, fix, ctx);
	}
	const plan = planIcon(new Plan(ctx.cwd), directory, values).update(
		CONFIG_FILE,
		settings.contents,
		settings.changed,
	);
	return runAddPlan(plan, options, ctx);
}
