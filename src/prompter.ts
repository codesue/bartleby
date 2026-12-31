import type { ReadStream, WriteStream } from "node:tty";
import { styleText } from "node:util";
import * as clack from "@clack/prompts";
import { colorTile, showsHexColors, withoutGreen } from "./color.js";
import { CanceledError } from "./errors.js";
import { errors, questions } from "./messages.js";
import { type QuestionStep, questionSteps } from "./question-steps.js";

export interface TextQuestion {
	message: string;
	/** The flag that supplies this value, such as `--name`. Named in the error outside a terminal. */
	flag: string;
	placeholder?: string;
	initialValue?: string;
	/** The answer when someone presses Enter without typing. Show it in the placeholder. */
	defaultValue?: string;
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
	/** Puts a heading before each step of the questions for `flags`. Leave out a flag that won't be asked for. */
	startSteps(flags: string[]): void;
	/** Ends the current group of questions. Call it before other output. */
	endSteps(): void;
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
	private readonly output: WriteStream;
	private readonly streams: { input: ReadStream; output: WriteStream };
	private steps: QuestionStep[] = [];
	private current: QuestionStep | undefined;
	/** True when the line beside the questions needs an end. */
	private isOpen = false;

	constructor(
		stdin: ReadStream = process.stdin,
		stdout: WriteStream = process.stdout,
	) {
		this.output = withoutGreen(stdout);
		this.streams = { input: stdin, output: this.output };
	}

	startSteps(flags: string[]): void {
		this.endSteps();
		this.steps = questionSteps(flags);
	}

	endSteps(): void {
		this.endGroup();
		this.steps = [];
		this.current = undefined;
	}

	private endGroup(): void {
		if (this.isOpen)
			this.output.write(`${styleText("gray", clack.S_BAR_END)}\n\n`);
		this.isOpen = false;
	}

	/** Shows the heading for the step that asks for `flag`, unless it's already there. */
	private showStep(flag: string): void {
		const step = this.steps.find(({ flags }) => flags.includes(flag));
		if (step && step !== this.current) {
			this.endGroup();
			const number = this.steps.indexOf(step) + 1;
			const heading = questions.step(number, this.steps.length, step.title);
			this.output.write(
				`${styleText("gray", clack.S_BAR_START)}  ${styleText("bold", heading)}\n`,
			);
			this.current = step;
		}
		this.isOpen = true;
	}

	async text(question: TextQuestion): Promise<string> {
		this.showStep(question.flag);
		const { defaultValue, validate } = question;
		const check = (value = "") => {
			if (value === "" && defaultValue !== undefined) return undefined;
			return validate?.(value);
		};
		const answer = await clack.text({
			...this.streams,
			message: question.message,
			placeholder: question.placeholder,
			initialValue: question.initialValue,
			defaultValue,
			validate: check,
		});
		// clack gives undefined for an empty answer.
		return unlessCanceled<string | undefined>(answer) ?? "";
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		this.showStep(question.flag);
		const showColors = showsHexColors(this.output);
		const answer = await clack.select<T>({
			...this.streams,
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
		this.showStep(question.flag);
		const answer = await clack.multiselect<T>({
			...this.streams,
			message: question.message,
			options: question.options as clack.Option<T>[],
			initialValues: question.initialValues,
			required: false,
		});
		return unlessCanceled<T[]>(answer);
	}

	async choose(question: ChooseQuestion): Promise<string> {
		this.isOpen = true;
		return unlessCanceled<string>(
			await clack.select({ ...question, ...this.streams }),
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

	startSteps(): void {}

	endSteps(): void {}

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
