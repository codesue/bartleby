import { describe, expect, it } from "vitest";
import { changedLines, measureChange } from "../src/diff.js";

describe("measureChange", () => {
	const change = (a: string, b: string) =>
		measureChange(Buffer.from(a), Buffer.from(b));

	it("counts added and removed lines", () => {
		expect(change("a\nb\nc\n", "a\nc\nd\ne\n")).toEqual({
			added: 2,
			removed: 1,
		});
	});

	it("ignores a final newline and Windows line endings", () => {
		expect(change("a\nb", "a\r\nb\r\n")).toEqual({ added: 0, removed: 0 });
	});

	it("treats files with NUL bytes as binary", () => {
		expect(change("a", "\0png")).toBe("binary");
	});
});

describe("changedLines", () => {
	const marks = { kept: " ", removed: "-", added: "+" };
	const shown = (a: string, b: string) =>
		changedLines(Buffer.from(a), Buffer.from(b))?.map((group) =>
			group.map((line) => `${marks[line.kind]}${line.text}`).join(""),
		);

	it("shows three unchanged lines around each change, and joins groups that meet", () => {
		const before = [..."abcdefghijklmnopqrst"].join("\n");
		expect(shown(before, before.replace("b", "B"))).toEqual([" a-b+B c d e"]);
		expect(shown(before, before.replace("b", "B").replace("s", "S"))).toEqual([
			" a-b+B c d e",
			" p q r-s+S t",
		]);
		expect(shown(before, before.replace("b", "B").replace("i", "I"))).toEqual([
			" a-b+B c d e f g h-i+I j k l",
		]);
	});

	it.each([
		["binary files", "a", "\0png"],
		["files with the same lines", "a\nb", "a\r\nb\r\n"],
	])("shows nothing for %s", (_name, a, b) => {
		expect(shown(a, b)).toBeUndefined();
	});
});
