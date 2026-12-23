// Compares the ## headings of a Markdown file with the ones in its template.
import { sectionHeadings } from "./site.js";

/**
 * Other names people give a template's sections, in lowercase. A heading
 * counts as renamed only when its whole text is one of these.
 */
const OTHER_NAMES: Record<string, string[]> = {
	Install: ["installation", "installing", "how to install"],
	Usage: ["how to use", "how to use it", "using it"],
	Contributing: ["contribute", "contributions", "how to contribute"],
	License: ["licence", "licensing"],
};

export interface HeadingDifference {
	/** The template's heading. */
	heading: string;
	/** What the file calls that section, or undefined if it has none. */
	called: string | undefined;
}

/** A heading's words in lowercase, without emoji or punctuation around them. */
const plain = (heading: string) =>
	heading.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/** The template's sections that `text` doesn't have, or has under another name. */
export function compareHeadings(
	text: string,
	template: string,
): HeadingDifference[] {
	const headings = sectionHeadings(text);
	const differences: HeadingDifference[] = [];
	for (const heading of sectionHeadings(template)) {
		if (headings.some((own) => plain(own) === plain(heading))) continue;
		const others = OTHER_NAMES[heading] ?? [];
		const called = headings.find((own) => others.includes(plain(own)));
		differences.push({ heading, called });
	}
	return differences;
}
