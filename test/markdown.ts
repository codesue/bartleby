// Checks Markdown the way `npm run check` does, with the markdownlint rules in
// .markdownlint-cli2.jsonc.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { lint } from "markdownlint/promise";
import { packageRoot } from "../src/paths.js";

async function rules(): Promise<Record<string, unknown>> {
	const text = await readFile(
		path.join(packageRoot, ".markdownlint-cli2.jsonc"),
		"utf8",
	);
	// The file only has whole-line comments.
	const json = text.replace(/^\s*\/\/.*$/gm, "");
	return (JSON.parse(json) as { config: Record<string, unknown> }).config;
}

/** One line per problem, such as "README.md:3 MD022 Headings should be surrounded by blank lines". Empty when the Markdown passes. */
export async function markdownProblems(
	name: string,
	text: string,
): Promise<string[]> {
	const results = await lint({
		strings: { [name]: text },
		config: await rules(),
	});
	return (results[name] ?? []).map(
		(error) =>
			`${name}:${error.lineNumber} ${error.ruleNames[0]} ${error.ruleDescription}`,
	);
}
