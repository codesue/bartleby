import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Context } from "../src/context.js";
import { BartlebyError } from "../src/errors.js";
import { measureChange, Plan, runPlan } from "../src/plan.js";
import { FakePrompter, noGlobalIgnore, tempDir } from "./helpers.js";

function context(cwd: string, prompter = new FakePrompter({}, false)) {
	const lines: string[] = [];
	const ctx: Context = {
		cwd,
		prompter,
		stdout: {
			write: (text: string) => lines.push(...text.trimEnd().split("\n")),
		},
		stderr: { write: () => {} },
		now: new Date(2026, 11, 15),
		globalIgnore: async () => noGlobalIgnore,
	};
	return { ctx, lines, prompter };
}

describe("Plan", () => {
	it("writes new files, creating folders as needed", async () => {
		const dir = await tempDir();
		const { ctx, lines } = context(dir);
		await runPlan(new Plan(dir).write("a/b/c.txt", "hello"), {}, ctx);
		expect(await readFile(path.join(dir, "a/b/c.txt"), "utf8")).toBe("hello");
		expect(lines).toEqual(["Wrote a/b/c.txt"]);
	});

	it("writes binary contents", async () => {
		const dir = await tempDir();
		const { ctx } = context(dir);
		const bytes = new Uint8Array([0, 1, 2, 255]);
		await runPlan(new Plan(dir).write("x.bin", bytes), {}, ctx);
		expect(new Uint8Array(await readFile(path.join(dir, "x.bin")))).toEqual(
			bytes,
		);
	});

	it("describes and writes nothing with --prefer-not", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		await writeFile(path.join(dir, "same.txt"), "same");
		const { ctx, lines } = context(dir);
		const plan = new Plan(dir)
			.write("new.txt", "new")
			.write("old.txt", "changed")
			.write("same.txt", "same");
		await runPlan(plan, { preferNot: true }, ctx);
		expect(lines).toEqual([
			"Would write new.txt (new)",
			"Would skip old.txt (exists; use --force to replace it)",
			"Would leave same.txt as it is (no changes)",
		]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("old");
		await expect(readFile(path.join(dir, "new.txt"))).rejects.toThrow();
	});

	it("says it would replace with --prefer-not and --force", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines } = context(dir);
		await runPlan(
			new Plan(dir).write("old.txt", "changed"),
			{ preferNot: true, force: true },
			ctx,
		);
		expect(lines).toEqual([
			"Would replace old.txt (adds 1 line and removes 1 line)",
		]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("old");
	});

	it("with --prefer-not in a terminal, says it would ask, and asks nothing", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines, prompter } = context(dir, new FakePrompter());
		await runPlan(
			new Plan(dir).write("old.txt", "changed"),
			{ preferNot: true },
			ctx,
		);
		expect(lines).toEqual([
			"Would ask before replacing old.txt (adds 1 line and removes 1 line)",
		]);
		expect(prompter.asked).toEqual([]);
	});

	it("reports the files it wrote before a write fails", async () => {
		const dir = await tempDir();
		const locked = path.join(dir, "locked");
		await mkdir(locked);
		await chmod(locked, 0o500);
		const { ctx, lines } = context(dir);
		const error = await runPlan(
			new Plan(dir).write("a.txt", "a").write("locked/b.txt", "b"),
			{},
			ctx,
		).catch((e) => e);
		await chmod(locked, 0o700);
		expect(error).toBeInstanceOf(BartlebyError);
		expect(error.message).toContain("Could not write locked/b.txt");
		expect(lines).toEqual(["Wrote a.txt"]);
	});

	it("skips existing files outside a terminal without --force", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines, prompter } = context(dir);
		await runPlan(new Plan(dir).write("old.txt", "changed"), {}, ctx);
		expect(lines).toEqual([
			"Skipped old.txt (exists; use --force to replace it)",
		]);
		expect(prompter.asked).toEqual([]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("old");
	});

	it("replaces existing files with --force", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines } = context(dir);
		await runPlan(
			new Plan(dir).write("old.txt", "changed"),
			{ force: true },
			ctx,
		);
		expect(lines).toEqual([
			"Replaced old.txt (adds 1 line and removes 1 line)",
		]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("changed");
	});

	it("asks before replacing in a terminal", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "keep.txt"), "old");
		await writeFile(path.join(dir, "swap.txt"), "old");
		const prompter = new FakePrompter({
			"keep.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?": false,
			"swap.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?": true,
		});
		const { ctx, lines } = context(dir, prompter);
		await runPlan(
			new Plan(dir).write("keep.txt", "new").write("swap.txt", "new"),
			{},
			ctx,
		);
		expect(lines).toEqual([
			"Skipped keep.txt (you chose to keep it)",
			"Replaced swap.txt (adds 1 line and removes 1 line)",
		]);
		expect(await readFile(path.join(dir, "keep.txt"), "utf8")).toBe("old");
		expect(await readFile(path.join(dir, "swap.txt"), "utf8")).toBe("new");
	});

	it("does not ask about files whose contents already match", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "same.txt"), "same");
		const { ctx, lines, prompter } = context(dir, new FakePrompter());
		await runPlan(new Plan(dir).write("same.txt", "same"), {}, ctx);
		expect(prompter.asked).toEqual([]);
		expect(lines).toEqual(["Left same.txt as it is (no changes)"]);
	});

	it("asks every question before writing anything", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "b.txt"), "old");
		const prompter = new FakePrompter({
			"b.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?": true,
		});
		let seenWhenAsked: string | undefined;
		prompter.confirm = async (question) => {
			seenWhenAsked = await readFile(path.join(dir, "a.txt"), "utf8").catch(
				() => "missing",
			);
			return FakePrompter.prototype.confirm.call(prompter, question);
		};
		const { ctx } = context(dir, prompter);
		await runPlan(
			new Plan(dir).write("a.txt", "a").write("b.txt", "b"),
			{},
			ctx,
		);
		expect(seenWhenAsked).toBe("missing");
	});

	it("names a folder that stands where a file should go", async () => {
		const dir = await tempDir();
		await mkdir(path.join(dir, "taken"));
		const { ctx } = context(dir);
		const error = await runPlan(
			new Plan(dir).write("taken", "x"),
			{ preferNot: true },
			ctx,
		).catch((e) => e);
		expect(error).toBeInstanceOf(BartlebyError);
		expect(error.message).toContain("Could not write taken");
	});

	it("names a file that stands where a folder should go", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "out"), "a file");
		const { ctx } = context(dir);
		const error = await runPlan(
			new Plan(dir).write("out/x.txt", "x"),
			{},
			ctx,
		).catch((e) => e);
		expect(error).toBeInstanceOf(BartlebyError);
		expect(error.why).toBe("out is a file, so it can't hold other files");
	});

	it("refuses to plan the same file twice", async () => {
		const dir = await tempDir();
		expect(() =>
			new Plan(dir).write("a.txt", "1").write("./a.txt", "2"),
		).toThrow();
	});
});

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

describe("Plan.display", () => {
	const cwd = path.resolve("/work/project");
	const plan = new Plan(cwd);
	const slashes = (shown: string) => shown.split(path.sep).join("/");

	it.each([
		["a file in the working folder", path.join(cwd, "a/b.md"), "a/b.md"],
		["the working folder itself", cwd, "."],
		[
			"a file whose name starts with two dots",
			path.join(cwd, "..notes"),
			"..notes",
		],
		[
			"a file outside it, as an absolute path",
			path.resolve("/work/blog/x.md"),
			slashes(path.resolve("/work/blog/x.md")),
		],
	])("shows %s", (_name, absolute, shown) => {
		expect(plan.display(absolute)).toBe(shown);
	});
});
