// The steps that new and init group their questions into.
import { questions } from "./messages.js";

export interface QuestionStep {
	title: string;
	/** The flags whose questions are in this step. */
	flags: string[];
}

/** Every step, in the order that new and init ask their questions. */
const STEPS: readonly QuestionStep[] = [
	{
		title: questions.steps.project,
		flags: ["path", "--name", "--tagline", "--summary"],
	},
	{
		title: questions.steps.author,
		flags: ["--author", "--author-website"],
	},
	{
		title: questions.steps.publishing,
		flags: ["--repository", "--topics", "--registries"],
	},
	{
		title: questions.steps.page,
		flags: ["--site-url", "--initial", "--accent"],
	},
];

/** The steps that ask for any of `flags`. Empty if there's only one, because it needs no heading. */
export function questionSteps(flags: string[]): QuestionStep[] {
	const steps = STEPS.filter((step) =>
		step.flags.some((flag) => flags.includes(flag)),
	);
	return steps.length > 1 ? steps : [];
}
