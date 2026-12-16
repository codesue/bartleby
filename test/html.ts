// Checks built pages with html-validate's recommended rules, which cover
// valid HTML, accessibility basics and the document's head.
import { HtmlValidate } from "html-validate";

const validator = new HtmlValidate({ extends: ["html-validate:recommended"] });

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
