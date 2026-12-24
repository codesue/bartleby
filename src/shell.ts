// Paths and names in the commands Bartleby prints, for people to paste into a
// POSIX shell such as bash or zsh.

/** Text a POSIX shell reads as it is, with no quotes. */
const SAFE = /^[\w./@%+=:,-]+$/;

/**
 * `text` as one word a POSIX shell reads literally: as it is when that's
 * safe, else in single quotes, inside which nothing is expanded.
 */
export function shellQuote(text: string): string {
	if (SAFE.test(text)) return text;
	return `'${text.replace(/'/g, `'\\''`)}'`;
}
