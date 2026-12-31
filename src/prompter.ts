import * as clack from "@clack/prompts";
import { colorTile, showsHexColors, withoutGreen } from "./color.js";
import { CanceledError } from "./errors.js";
import { errors } from "./messages.js";

export interface TextQuestion {
	message: string;
	/** The flag that supplies this value, such as `--name`. Named in the error outside a terminal. */
	flag: string;
	placeholder?: string;
	initialValue?: string;
	/** Returns a problem to show, or undefined if the value is fine. */
	validate?: (value: string) => string | undefined;
}

export interface SelectOption<T extends string> {
	value: T;
	label?: string;
	hint?: string;
	/** A #rrggbb color to show before the label, in a terminal that can. */
	color?: string;
}

export interface SelectQuestion<T extends string> {
	message: string;
	flag: string;
	options: SelectOption<T>[];
	initialValue?: T;
}

export interface MultiselectQuestion<T extends string> {
	message: string;
	flag: string;
	options: { value: T; label?: string; hint?: string }[];
	/** The options ticked to begin with. */
	initialValues?: T[];
}

/** A choice about what the command does next, not a value, so no flag supplies it. */
export interface ChooseQuestion {
	message: string;
	options: { value: string; label: string }[];
	initialValue: string;
}

/**
 * Every question Bartleby asks goes through a Prompter. In a terminal it is
 * clack; outside one it refuses to ask; in tests it is a fake with scripted answers.
 */
export interface Prompter {
	/** False outside a terminal or with --no-input. Commands never ask when this is false. */
	readonly interactive: boolean;
	/** True when --no-input turned questions off, so errors can include that. */
	readonly noInput?: boolean;
	text(question: TextQuestion): Promise<string>;
	select<T extends string>(question: SelectQuestion<T>): Promise<T>;
	/** Any number of options, including none. */
	multiselect<T extends string>(question: MultiselectQuestion<T>): Promise<T[]>;
	choose(question: ChooseQuestion): Promise<string>;
}

/** The problem with a one-line text value, if it has one. */
export function lineProblem(value: string): "empty" | "multiline" | undefined {
	if (!value.trim()) return "empty";
	if (/[\r\n]/.test(value)) return "multiline";
	return undefined;
}

function unlessCanceled<T>(answer: T | symbol): T {
	if (clack.isCancel(answer)) throw new CanceledError();
	return answer as T;
}

/** An option as clack takes it, with a tile of its color if it has one. */
export function clackOption<T extends string>(
	{ color, ...option }: SelectOption<T>,
	showColors: boolean,
): clack.Option<T> {
	if (!color || !showColors) return option as clack.Option<T>;
	const label = `${colorTile(color)} ${option.label ?? option.value}`;
	return { ...option, label } as clack.Option<T>;
}

export class ClackPrompter implements Prompter {
	readonly interactive = true;
	private readonly output = withoutGreen(process.stdout);

	async text(question: TextQuestion): Promise<string> {
		const { validate } = question;
		const answer = await clack.text({
			output: this.output,
			message: question.message,
			placeholder: question.placeholder,
			initialValue: question.initialValue,
			validate: validate && ((value) => validate(value ?? "")),
		});
		// clack gives undefined for an empty answer.
		return unlessCanceled<string | undefined>(answer) ?? "";
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		const showColors = showsHexColors(process.stdout);
		const answer = await clack.select<T>({
			output: this.output,
			message: question.message,
			options: question.options.map((option) =>
				clackOption(option, showColors),
			),
			initialValue: question.initialValue,
		});
		return unlessCanceled<T>(answer);
	}

	async multiselect<T extends string>(
		question: MultiselectQuestion<T>,
	): Promise<T[]> {
		const answer = await clack.multiselect<T>({
			output: this.output,
			message: question.message,
			options: question.options as clack.Option<T>[],
			initialValues: question.initialValues,
			required: false,
		});
		return unlessCanceled<T[]>(answer);
	}

	async choose(question: ChooseQuestion): Promise<string> {
		return unlessCanceled<string>(
			await clack.select({ ...question, output: this.output }),
		);
	}
}

/**
 * Used outside a terminal, or with --no-input: a missing value is an error
 * that names its flag. Commands call checkMissing first, so the error names
 * every missing value and not only the first.
 */
export class NonInteractivePrompter implements Prompter {
	readonly interactive = false;

	constructor(readonly noInput = false) {}

	async text(question: TextQuestion): Promise<string> {
		throw errors.missingValues([question.flag], this.noInput);
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		throw errors.missingValues([question.flag], this.noInput);
	}

	async multiselect<T extends string>(
		question: MultiselectQuestion<T>,
	): Promise<T[]> {
		throw errors.missingValues([question.flag], this.noInput);
	}

	async choose(): Promise<string> {
		// Commands check `interactive` before choosing, so this is a bug if reached.
		throw new Error(
			"NonInteractivePrompter.choose was called; check prompter.interactive first.",
		);
	}
}

export function createPrompter(
	stdin: { isTTY?: boolean } = process.stdin,
	stdout: { isTTY?: boolean } = process.stdout,
): Prompter {
	return stdin.isTTY && stdout.isTTY
		? new ClackPrompter()
		: new NonInteractivePrompter();
}
