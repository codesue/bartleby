// Reading a project's own files, such as package.json or CHANGELOG.md.
import { readFile } from "node:fs/promises";
import { describeFsError, errors } from "./messages.js";

/**
 * A text file's contents, or undefined if it doesn't exist. Any other problem
 * reading it is an error that names `shown`, the path as the reader sees it.
 */
export async function readIfExists(
	file: string,
	shown: string,
): Promise<string | undefined> {
	try {
		return await readFile(file, "utf8");
	} catch (error) {
		const code = (error as NodeJS.ErrnoException).code;
		// ENOTDIR: a file stands where one of its folders would be.
		if (code === "ENOENT" || code === "ENOTDIR") return undefined;
		throw errors.cannotReadFile(shown, describeFsError(error, "read"));
	}
}
