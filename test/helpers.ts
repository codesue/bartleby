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

/**
 * Scripted answers, keyed by flag for text, select, and multiselect questions,
 * and by message for choices such as whether to replace a file. A multiselect answer is its values
 * separated by commas, "" for none. A list answers the same key several
 * times, in order. Records every question asked, and the answer or ticks each
 * one starts with.
 */
export class FakePrompter implements Prompter {
	readonly asked: string[] = [];
	readonly offered: Record<string, unknown> = {};

	constructor(
		private readonly answers: Record<string, string | string[]> = {},
		readonly interactive = true,
	) {}

	private answer(key: string, flag?: string): string {
		this.asked.push(key);
		if (!this.interactive) throw errors.missingValue(flag ?? key);
		const answer = this.answers[key];
		if (answer === undefined)
			throw new Error(`FakePrompter has no answer for "${key}".`);
		if (!Array.isArray(answer)) return answer;
		const next = answer.shift();
		if (next === undefined)
			throw new Error(`FakePrompter ran out of answers for "${key}".`);
		return next;
	}

	async text(question: TextQuestion) {
		this.offered[question.flag] = question.initialValue;
		return this.answer(question.flag, question.flag);
	}

	async select<T extends string>(question: SelectQuestion<T>) {
		return this.answer(question.flag, question.flag) as T;
	}

	async multiselect<T extends string>(question: MultiselectQuestion<T>) {
		this.offered[question.flag] = question.initialValues;
		const answer = this.answer(question.flag, question.flag);
		return answer.split(",").filter(Boolean) as T[];
	}

	async choose(question: ChooseQuestion) {
		this.offered[question.message] = question.initialValue;
		return this.answer(question.message);
	}
}

const made: string[] = [];
afterEach(async () => {
	await Promise.all(
		made.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
	);
});

/** An empty temporary folder, removed after the test. */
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
