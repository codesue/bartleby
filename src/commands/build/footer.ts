// The footer of every page on the site: the project page, the docs, and 404.html.
import type { FooterLink } from "../../footer.js";
import { renderHtml } from "../../templates.js";

export interface Footer {
	name: string;
	version: string | null;
	links: FooterLink[];
	author: string;
	authorWebsite: string;
}

/**
 * The footer's HTML. `home` is the link from this page to the project page, with
 * a slash at the end. It's null on the project page itself.
 */
export async function renderFooter(
	footer: Footer,
	home: string | null,
): Promise<string> {
	const html = await renderHtml("site/footer.html.njk", { ...footer, home });
	return html.trim();
}
