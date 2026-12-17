// A post's file name, and so its URL, comes from its title.

/** Latin letters that don't break down into a base letter and an accent. */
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
 * The longest slug, in characters. A character can take up to 4 bytes in a
 * file name, so 60 keeps a draft's file name, such as
 * `<slug>-newsletter.md`, under the 255-byte limit most systems have.
 */
export const SLUG_LIMIT = 60;

/**
 * Lowercase letters and digits separated by single hyphens. Latin letters
 * lose their accents, so "Crème" becomes "creme"; letters in other scripts
 * stay as they are. Apostrophes are removed, and every other run of
 * characters becomes one hyphen. A slug longer than SLUG_LIMIT is cut at the
 * last hyphen that fits. Empty when the title has no letters or digits.
 */
export function slugify(title: string): string {
	const slug = title
		.normalize("NFKD")
		// Only Latin accents go: in other scripts, marks are part of the letter.
		.replace(/(\p{Script=Latin})\p{M}+/gu, "$1")
		.normalize("NFC")
		.toLowerCase()
		.replace(/[ßæøœłđðþ]/g, (letter) => LETTERS[letter] ?? letter)
		// Straight and curly apostrophes, and the modifier letter apostrophe.
		.replace(/['‘’ʼ]/g, "")
		.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")
		.replace(/^-+|-+$/g, "");
	const characters = [...slug];
	if (characters.length <= SLUG_LIMIT) return slug;
	const cut = characters.slice(0, SLUG_LIMIT + 1).join("");
	const lastHyphen = cut.lastIndexOf("-");
	if (lastHyphen > 0) return cut.slice(0, lastHyphen);
	return characters.slice(0, SLUG_LIMIT).join("");
}
