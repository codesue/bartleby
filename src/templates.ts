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

// Compiled HTML templates, by name. Every docs page uses the same one.
const htmlTemplates = new Map<string, nunjucks.Template>();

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
	let template = htmlTemplates.get(name);
	if (!template) {
		const source = (await readTemplate(name)).toString("utf8");
		template = new nunjucks.Template(source, htmlEnv);
		htmlTemplates.set(name, template);
	}
	return template.render(values);
}
