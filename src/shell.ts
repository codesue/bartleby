// Paths in the commands Bartleby prints, for people to paste into a POSIX
// shell such as bash or zsh.

const SAFE = /^[\w./@%+=:,-]+$/;

/** True when a POSIX shell reads `text` as it is, with no quotes. */
export function isShellSafe(text: string): boolean {
	return SAFE.test(text);
}

/**
 * `text` as one word a POSIX shell reads literally: as it is when that's
 * safe, else in single quotes, inside which nothing is expanded.
 */
export function shellQuote(text: string): string {
	return isShellSafe(text) ? text : `'${text.replace(/'/g, `'\\''`)}'`;
}
