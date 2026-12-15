import { stat } from "node:fs/promises";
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
import { drawIcon, loadCharter, toInitial } from "../../icon.js";
import { errors, problems, questions, warnings } from "../../messages.js";
import { Plan, run, type WriteOptions } from "../../plan.js";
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

/**
 * The initial from the argument, then from .bartleby.toml, then from a
 * question. A lowercase letter becomes its capital: "b" becomes "B".
 */
async function resolveInitial(
	font: Font,
	argument: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<string> {
	const given = argument ?? textSetting(config, "initial");
	if (given !== undefined) {
		const checked = checkInitial(font, given);
		if ("initial" in checked) return checked.initial;
		if (checked.problem === "notInCharter")
			throw errors.letterNotInFont(toInitial(given) ?? given);
		if (argument !== undefined) throw errors.invalidInitial(argument);
		throw errors.badSavedValue(
			CONFIG_FILE,
			"initial",
			given,
			"one letter, such as B",
		);
	}

	if (!ctx.prompter.interactive)
		throw errors.missingArgument("initial", "bartleby add icon B");
	const name = textSetting(config, "name") ?? path.basename(ctx.cwd);
	const answer = await ctx.prompter.text({
		message: questions.initial,
		flag: "initial",
		initialValue: name.match(/\p{L}/u)?.[0]?.toUpperCase(),
		validate: (value) => {
			const checked = checkInitial(font, value);
			return "problem" in checked ? problems[checked.problem] : undefined;
		},
	});
	const checked = checkInitial(font, answer);
	if ("problem" in checked) throw errors.invalidInitial(answer);
	return checked.initial;
}

/** The accent from --accent, then from .bartleby.toml, then from a question. */
async function chooseAccent(
	flag: string | undefined,
	config: ProjectConfig,
	ctx: Context,
): Promise<Accent> {
	const tones = await accentTones();
	const names = [...tones.keys()];
	const nameList = `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;

	if (flag !== undefined) {
		const accent = resolveAccent(flag, tones);
		if (!accent) throw errors.invalidAccent(flag, nameList);
		return accent;
	}

	const saved = textSetting(config, "accent");
	if (saved !== undefined) {
		const accent = resolveAccent(saved, tones);
		if (!accent)
			throw errors.badSavedValue(
				CONFIG_FILE,
				"accent",
				saved,
				"an accent name or a hex color",
			);
		return accent;
	}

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
		validate: (value) => (normalizeHex(value) ? undefined : problems.notHex),
	});
	const accent = resolveAccent(hex, tones);
	if (!accent) throw errors.invalidAccent(hex, nameList);
	return accent;
}

/** `public/` if the project has one, as Astro and Vite sites do, else `icons/`. */
async function defaultFolder(cwd: string): Promise<string> {
	const info = await stat(path.join(cwd, "public")).catch(() => undefined);
	return info?.isDirectory() ? "public" : "icons";
}

/**
 * Writes the favicon files for a project's initial and accent, and saves both
 * in .bartleby.toml so running it again asks nothing.
 */
export async function addIcon(
	initialArgument: string | undefined,
	options: AddIconOptions,
	ctx: Context,
) {
	const config = await readProjectConfig(ctx.cwd);
	const font = await loadCharter();
	const initial = await resolveInitial(font, initialArgument, config, ctx);
	const accent = await chooseAccent(options.accent, config, ctx);

	const ratio = contrastRatio(INK, accent.fill);
	if (ratio < MIN_CONTRAST)
		ctx.stderr.write(
			`${warnings.lowContrast(accent.fill, ratio, MIN_CONTRAST)}\n`,
		);

	const icon = drawIcon(font, initial, accent.fill);
	const out = options.out ?? (await defaultFolder(ctx.cwd));
	const settings = updateConfig(config, { initial, accent: accent.setting });
	const plan = new Plan(ctx.cwd)
		.write(path.join(out, "favicon.svg"), icon.svg)
		.write(path.join(out, "favicon.png"), icon.faviconPng)
		.write(path.join(out, "apple-touch-icon.png"), icon.appleTouchPng)
		.update(CONFIG_FILE, settings.contents, settings.changed);
	return run(plan, options, ctx);
}
