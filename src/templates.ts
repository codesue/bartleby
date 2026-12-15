// Renders the templates in templates/. They are Markdown, not HTML, so
// nothing is escaped. A value the template uses but isn't given is an error.
import nunjucks from "nunjucks";
import { readTemplate } from "./paths.js";

const env = new nunjucks.Environment(null, {
	autoescape: false,
	throwOnUndefined: true,
	trimBlocks: true,
	lstripBlocks: true,
});

/** Renders `templates/<name>` with the given values. */
export async function render(
	name: string,
	values: Record<string, unknown>,
): Promise<string> {
	const source = (await readTemplate(name)).toString("utf8");
	return env.renderString(source, values);
}
