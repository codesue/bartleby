// Every message people see. Plain and specific, no jokes; see the voice guide.
export { checks, type Problem } from "./messages/checks.js";
export {
	describeFsError,
	errors,
	nameCommand,
	type StartAgain,
} from "./messages/errors.js";
export { help } from "./messages/help.js";
export {
	answerProblems,
	questions,
	suggestions,
} from "./messages/questions.js";
export { report } from "./messages/report.js";
export {
	type Change,
	listWords,
	SETTINGS_GUIDE,
	TAGLINE_LENGTH,
	tagline,
	webAddress,
} from "./messages/shared.js";
export {
	contrastFixes,
	ignoredCount,
	type LeftBehindFix,
	type LinkPlace,
	taglineFixes,
	warnings,
	withName,
} from "./messages/warnings.js";
