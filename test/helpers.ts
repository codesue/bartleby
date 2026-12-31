import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach } from "vitest";
import { run } from "../src/cli.js";
import type { Context } from "../src/context.js";
import { errors } from "../src/messages.js";
import type {
	ChooseQuestion,
	MultiselectQuestion,
	Prompter,
	SelectQuestion,
	TextQuestion,
} from "../src/prompter.js";
import { questionSteps } from "../src/question-steps.js";

/** The answer, if it's one of the options. A terminal offers no others. */
function offered(
	answer: string,
	options: { value: string }[],
	question: string,
): string {
	const values = options.map((option) => option.value);
	if (!values.includes(answer))
		throw new Error(
			`FakePrompter's answer "${answer}" for ${question} isn't one of the options: ${values.join(", ")}.`,
		);
	return answer;
}

/**
 * Scripted answers, keyed by flag for text, select, and multiselect questions,
 * and by message for choices such as whether to replace a file. A multiselect
 * answer is its values separated by commas, "" for none. A list answers the
 * same key several times, in order. Records every question asked, and the
 * answer or ticks each one starts with.
 */
export class FakePrompter implements Prompter {
	readonly asked: string[] = [];
	readonly offered: Record<string, unknown> = {};
	/** The flags that the command grouped into steps. */
	stepFlags: string[] = [];

	constructor(
		private readonly answers: Record<string, string | string[]> = {},
		readonly interactive = true,
	) {}

	private answer(key: string, flag?: string): string {
		this.asked.push(key);
		if (!this.interactive) throw errors.missingValues([flag ?? key]);
		const answer = this.answers[key];
		if (answer === undefined)
			throw new Error(`FakePrompter has no answer for "${key}".`);
		if (!Array.isArray(answer)) return answer;
		const next = answer.shift();
		if (next === undefined)
			throw new Error(`FakePrompter ran out of answers for "${key}".`);
		return next;
	}

	startSteps(flags: string[]) {
		this.stepFlags = flags;
	}

	endSteps() {}

	async text(question: TextQuestion) {
		const { defaultValue, flag, initialValue } = question;
		this.offered[flag] = initialValue ?? defaultValue;
		const answer = this.answer(flag, flag);
		if (answer === "" && defaultValue !== undefined) return defaultValue;
		// A terminal wouldn't accept an answer that fails validation.
		const problem = question.validate?.(answer);
		if (problem !== undefined)
			throw new Error(
				`FakePrompter's answer "${answer}" for ${question.flag} would be refused: ${problem}`,
			);
		return answer;
	}

	async select<T extends string>(question: SelectQuestion<T>) {
		const answer = this.answer(question.flag, question.flag);
		return offered(answer, question.options, question.flag) as T;
	}

	async multiselect<T extends string>(question: MultiselectQuestion<T>) {
		this.offered[question.flag] = question.initialValues;
		const answer = this.answer(question.flag, question.flag);
		const values = answer.split(",").filter(Boolean);
		for (const value of values) offered(value, question.options, question.flag);
		return values as T[];
	}

	async choose(question: ChooseQuestion) {
		this.offered[question.message] = question.initialValue;
		const answer = this.answer(question.message);
		return offered(answer, question.options, question.message);
	}
}

/** The questions a command said it would ask, in the order of their steps. */
export function stepOrder({ stepFlags }: FakePrompter): string[] {
	const steps = questionSteps(stepFlags);
	return steps
		.flatMap((step) => step.flags)
		.filter((flag) => stepFlags.includes(flag));
}

const made: string[] = [];
afterEach(async () => {
	await Promise.all(
		made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
	);
});

/** An empty temporary directory, removed after the test. */
export async function tempDir(): Promise<string> {
	const dir = await mkdtemp(path.join(tmpdir(), "bartleby-test-"));
	made.push(dir);
	return dir;
}

export interface CliResult {
	code: number;
	stdout: string;
	stderr: string;
}

export async function cli(
	argv: string[],
	{
		cwd,
		prompter = new FakePrompter({}, false),
		now = new Date(2026, 11, 15),
	}: {
		cwd: string;
		prompter?: Prompter;
		now?: Date;
	},
): Promise<CliResult> {
	let stdout = "";
	let stderr = "";
	const ctx: Context = {
		cwd,
		prompter,
		stdout: { write: (text: string) => (stdout += text) },
		stderr: { write: (text: string) => (stderr += text) },
		now,
	};
	const code = await run(argv, ctx);
	return { code, stdout, stderr };
}

/** Every file under `dir`, as forward-slash paths relative to it, mapped to a hash of its contents. */
export async function snapshotTree(dir: string): Promise<Map<string, string>> {
	const tree = new Map<string, string>();
	for (const entry of await readdir(dir, {
		recursive: true,
		withFileTypes: true,
	})) {
		if (!entry.isFile()) continue;
		const full = path.join(entry.parentPath, entry.name);
		const hash = createHash("sha256")
			.update(await readFile(full))
			.digest("hex");
		tree.set(path.relative(dir, full).split(path.sep).join("/"), hash);
	}
	return tree;
}
