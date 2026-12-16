// A post's file name, and so its URL, comes from its title.

/** Letters that don't break down into a base letter and an accent. */
const LETTERS: Record<string, string> = {
	ß: "ss",
	æ: "ae",
	ø: "o",
	œ: "oe",
	ł: "l",
	đ: "d",
	ð: "d",
	þ: "th",
};

/**
 * Lowercase ASCII letters and digits separated by single hyphens.
 * Accents are dropped, apostrophes are removed, and every other run of
 * characters becomes one hyphen. Empty when the title has no letters or digits
 * that can be written in ASCII.
 */
export function slugify(title: string): string {
	return (
		title
			.normalize("NFKD")
			.replace(/\p{M}/gu, "")
			.toLowerCase()
			.replace(/[ßæøœłđðþ]/g, (letter) => LETTERS[letter] ?? letter)
			// Straight and curly apostrophes, and the modifier letter apostrophe.
			.replace(/['‘’ʼ]/g, "")
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
	);
}
