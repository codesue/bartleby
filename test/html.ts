// Checks built pages with the html-validate rules in .htmlvalidate.json, the
// same ones `npm run site` uses: valid HTML, accessibility basics, and the
// document's head.
import { readFileSync } from "node:fs";
import path from "node:path";
import { type ConfigData, HtmlValidate } from "html-validate";
import { packageRoot } from "../src/paths.js";

const config = JSON.parse(
	readFileSync(path.join(packageRoot, ".htmlvalidate.json"), "utf8"),
) as ConfigData;
const validator = new HtmlValidate(config);

/** One line per problem, such as "index.html:12:3 attribute-boolean-style ...". Empty when the page passes. */
export async function htmlProblems(
	name: string,
	html: string,
): Promise<string[]> {
	const report = await validator.validateString(html, name);
	return report.results.flatMap((result) =>
		result.messages.map(
			(message) =>
				`${name}:${message.line}:${message.column} ${message.ruleId} ${message.message}`,
		),
	);
}
