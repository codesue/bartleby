// Renders the templates in templates/. Most are Markdown or YAML, so nothing
// is escaped; HTML templates go through renderHtml, which escapes every value
// not marked safe. A value the template uses but isn't given is an error.
import nunjucks from "nunjucks";
import { readTemplate } from "./paths.js";

const options = {
	throwOnUndefined: true,
	trimBlocks: true,
	lstripBlocks: true,
};
const env = new nunjucks.Environment(null, { ...options, autoescape: false });
const htmlEnv = new nunjucks.Environment(null, {
	...options,
	autoescape: true,
});

/** Renders `templates/<name>` with the given values. */
export async function render(
	name: string,
	values: Record<string, unknown>,
): Promise<string> {
	const source = (await readTemplate(name)).toString("utf8");
	return env.renderString(source, values);
}

/** Renders an HTML template in `templates/`, escaping values unless they're marked `| safe`. */
export async function renderHtml(
	name: string,
	values: Record<string, unknown>,
): Promise<string> {
	const source = (await readTemplate(name)).toString("utf8");
	return htmlEnv.renderString(source, values);
}
