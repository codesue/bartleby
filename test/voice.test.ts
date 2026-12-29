// The voice guide (docs/voice.md) bans a few words and emoji in anything
// Bartleby writes or prints.
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { packageRoot, templatePath } from "../src/paths.js";

const banned = [
	"blazingly",
	"seamless",
	"powerful",
	"supercharge",
	"revolutionary",
	"simply",
	"just",
	"easy",
	"leverage",
	"robust",
];
const bannedWord = new RegExp(`\\b(?:${banned.join("|")})\\b`, "gi");
// Pictographs, except ©, ®, and ™, which Unicode counts but which are text.
const emoji = /(?![©®™])\p{Extended_Pictographic}/gu;

async function files(): Promise<string[]> {
	const templates = (await readdir(templatePath(), { recursive: true }))
		.map((entry) => entry.split("\\").join("/"))
		// License texts are legal text, copied word for word.
		.filter((entry) => entry.endsWith(".njk") && !entry.startsWith("license/"))
		.map((entry) => templatePath(entry));
	const directory = path.join(packageRoot, "src/messages");
	const messages = (await readdir(directory)).map((entry) =>
		path.join(directory, entry),
	);
	return [...templates, path.join(packageRoot, "src/messages.ts"), ...messages];
}

describe("voice", () => {
	it.each([
		["banned words", bannedWord],
		["emoji", emoji],
	])("templates and messages have no %s", async (_kind, pattern) => {
		const found: string[] = [];
		for (const file of await files()) {
			const lines = (await readFile(file, "utf8")).split("\n");
			lines.forEach((line, index) => {
				for (const [match] of line.matchAll(pattern))
					found.push(
						`${path.relative(packageRoot, file)}:${index + 1} ${match}`,
					);
			});
		}
		expect(found).toEqual([]);
	});
});
