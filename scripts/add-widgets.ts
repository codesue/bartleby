// Puts the widgets in Bartleby's own page, after bartleby build site.
// npm run site runs it.
//
// The widgets' HTML is in scripts/widgets/, not in site/index.md, because
// Markdown ends an HTML block at a blank line, unless it's a wide one, and reads
// indented lines after it as code. In site/index.md, a line such as <div data-widget="demo"></div>
// marks where scripts/widgets/demo.html goes.
import { readdir, readFile, writeFile } from "node:fs/promises";

const WIDGETS = new URL("widgets/", import.meta.url);
const PAGE = new URL("../_site/index.html", import.meta.url);

/** Each widget's HTML, by its name, such as "demo". */
export async function readWidgets(): Promise<Map<string, string>> {
	const widgets = new Map<string, string>();
	for (const file of await readdir(WIDGETS)) {
		if (!file.endsWith(".html")) continue;
		const html = await readFile(new URL(file, WIDGETS), "utf8");
		widgets.set(file.replace(/\.html$/, ""), html.trimEnd());
	}
	return widgets;
}

/** Replaces each marker with its widget, failing unless every widget is used once. */
export function addWidgets(html: string, widgets: Map<string, string>): string {
	const unused = new Set(widgets.keys());
	const filled = html.replace(
		/<div\b[^>]*\bdata-widget="([^"]*)"[^>]*>\s*<\/div>/g,
		(_marker, name: string) => {
			const widget = widgets.get(name);
			if (widget === undefined)
				throw new Error(
					`site/index.md has a marker for "${name}", but there's no scripts/widgets/${name}.html.`,
				);
			if (!unused.delete(name))
				throw new Error(`site/index.md has two markers for "${name}".`);
			return widget;
		},
	);
	const [missing] = unused;
	if (missing !== undefined)
		throw new Error(
			`site/index.md has no marker for scripts/widgets/${missing}.html. Add <div data-widget="${missing}"></div> where it goes.`,
		);
	return filled;
}

if (import.meta.main) {
	const html = await readFile(PAGE, "utf8");
	await writeFile(PAGE, addWidgets(html, await readWidgets()));
	console.log("Added the widgets to _site/index.html");
}
