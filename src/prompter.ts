import * as clack from "@clack/prompts";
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

export interface SelectQuestion<T extends string> {
	message: string;
	flag: string;
	options: { value: T; label?: string; hint?: string }[];
	initialValue?: T;
}

export interface MultiselectQuestion<T extends string> {
	message: string;
	flag: string;
	options: { value: T; label?: string; hint?: string }[];
	/** The options ticked to begin with. */
	initialValues?: T[];
}

export interface ConfirmQuestion {
	message: string;
	initialValue?: boolean;
}

/**
 * Every question Bartleby asks goes through a Prompter. In a terminal it is
 * clack; outside one it refuses to ask; in tests it is a fake with scripted answers.
 */
export interface Prompter {
	/** False outside a terminal or with --no-input. Commands never ask when this is false. */
	readonly interactive: boolean;
	/** True when --no-input turned questions off, so errors can say so. */
	readonly noInput?: boolean;
	text(question: TextQuestion): Promise<string>;
	select<T extends string>(question: SelectQuestion<T>): Promise<T>;
	/** Any number of options, including none. */
	multiselect<T extends string>(question: MultiselectQuestion<T>): Promise<T[]>;
	confirm(question: ConfirmQuestion): Promise<boolean>;
}

/** The problem with a one-line text value, if it has one. */
export function lineProblem(value: string): "empty" | "multiline" | undefined {
	if (!value.trim()) return "empty";
	if (/[\r\n]/.test(value)) return "multiline";
	return undefined;
}

/** Asks only when the value wasn't passed as a flag. */
export async function ask(
	prompter: Prompter,
	value: string | undefined,
	question: TextQuestion,
): Promise<string> {
	return value ?? prompter.text(question);
}

function unlessCanceled<T>(answer: T | symbol): T {
	if (clack.isCancel(answer)) throw new CanceledError();
	return answer as T;
}

export class ClackPrompter implements Prompter {
	readonly interactive = true;

	async text(question: TextQuestion): Promise<string> {
		const { validate } = question;
		const answer = await clack.text({
			message: question.message,
			placeholder: question.placeholder,
			initialValue: question.initialValue,
			validate: validate && ((value) => validate(value ?? "")),
		});
		// clack gives undefined for an empty answer.
		return unlessCanceled<string | undefined>(answer) ?? "";
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		const answer = await clack.select<T>({
			message: question.message,
			options: question.options as clack.Option<T>[],
			initialValue: question.initialValue,
		});
		return unlessCanceled<T>(answer);
	}

	async multiselect<T extends string>(
		question: MultiselectQuestion<T>,
	): Promise<T[]> {
		const answer = await clack.multiselect<T>({
			message: question.message,
			options: question.options as clack.Option<T>[],
			initialValues: question.initialValues,
			required: false,
		});
		return unlessCanceled<T[]>(answer);
	}

	async confirm(question: ConfirmQuestion): Promise<boolean> {
		const answer = await clack.confirm({
			message: question.message,
			initialValue: question.initialValue ?? false,
		});
		return unlessCanceled<boolean>(answer);
	}
}

/**
 * Used outside a terminal, or with --no-input: a missing value is an error
 * that names its flag.
 */
export class NonInteractivePrompter implements Prompter {
	readonly interactive = false;

	constructor(readonly noInput = false) {}

	async text(question: TextQuestion): Promise<string> {
		throw errors.missingValue(question.flag, this.noInput);
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		throw errors.missingValue(question.flag, this.noInput);
	}

	async multiselect<T extends string>(
		question: MultiselectQuestion<T>,
	): Promise<T[]> {
		throw errors.missingValue(question.flag, this.noInput);
	}

	async confirm(): Promise<boolean> {
		// Commands check `interactive` before confirming, so this is a bug if reached.
		throw new Error(
			"NonInteractivePrompter.confirm was called; check prompter.interactive first.",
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
