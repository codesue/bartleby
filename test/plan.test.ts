import { execFileSync } from "node:child_process";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Context } from "../src/context.js";
import { BartlebyError } from "../src/errors.js";
import { Plan, runAddPlan, runPlan } from "../src/plan.js";
import { FakePrompter, tempDir } from "./helpers.js";

function context(cwd: string, prompter = new FakePrompter({}, false)) {
	const lines: string[] = [];
	const warned: string[] = [];
	const ctx: Context = {
		cwd,
		prompter,
		stdout: {
			write: (text: string) => lines.push(...text.trimEnd().split("\n")),
		},
		stderr: {
			write: (text: string) => warned.push(...text.trimEnd().split("\n")),
		},
		now: new Date(2026, 11, 15),
	};
	return { ctx, lines, warned, prompter };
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

	it("describes and writes nothing with --dry-run", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		await writeFile(path.join(dir, "same.txt"), "same");
		const { ctx, lines } = context(dir);
		const plan = new Plan(dir)
			.write("new.txt", "new")
			.write("old.txt", "changed")
			.write("same.txt", "same");
		await runPlan(plan, { dryRun: true }, ctx);
		expect(lines).toEqual([
			"Would write new.txt (new)",
			"Would skip old.txt (exists; use --force to replace it)",
			"Would leave same.txt as it is (no changes)",
		]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("old");
		await expect(readFile(path.join(dir, "new.txt"))).rejects.toThrow();
	});

	it("says it would replace with --dry-run and --force", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines } = context(dir);
		await runPlan(
			new Plan(dir).write("old.txt", "changed"),
			{ dryRun: true, force: true },
			ctx,
		);
		expect(lines).toEqual([
			"Would replace old.txt (adds 1 line and removes 1 line)",
		]);
		expect(await readFile(path.join(dir, "old.txt"), "utf8")).toBe("old");
	});

	it("with --dry-run in a terminal, says it would ask, and asks nothing", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, lines, prompter } = context(dir, new FakePrompter());
		await runPlan(
			new Plan(dir).write("old.txt", "changed"),
			{ dryRun: true },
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
			"keep.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?":
				"no",
			"swap.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?":
				"yes",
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

	it("shows what would change, then asks again", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "same\nold\n");
		const question =
			"old.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?";
		const prompter = new FakePrompter({ [question]: ["show", "no"] });
		const { ctx, lines } = context(dir, prompter);
		await runPlan(new Plan(dir).write("old.txt", "same\nnew\n"), {}, ctx);
		expect(prompter.asked).toEqual([question, question]);
		expect(lines).toEqual([
			"Replacing old.txt removes the lines marked - and adds the lines marked +:",
			"    same",
			"  - old",
			"  + new",
			"Skipped old.txt (you chose to keep it)",
		]);
	});

	it("doesn't offer to show the changes to a binary file", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "x.bin"), "\0old");
		const { ctx, prompter } = context(dir, new FakePrompter());
		let offered: string[] = [];
		prompter.choose = async (question) => {
			offered = question.options.map((option) => option.value);
			return question.initialValue;
		};
		await runPlan(new Plan(dir).write("x.bin", "\0new"), {}, ctx);
		expect(offered).toEqual(["no", "yes"]);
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
			"b.txt already exists. Replacing it adds 1 line and removes 1 line. Replace it?":
				"yes",
		});
		let seenWhenAsked: string | undefined;
		prompter.choose = async (question) => {
			seenWhenAsked = await readFile(path.join(dir, "a.txt"), "utf8").catch(
				() => "missing",
			);
			return FakePrompter.prototype.choose.call(prompter, question);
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
			{ dryRun: true },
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

describe("runAddPlan", () => {
	/** A git repository with one file in each state, all of them different from what the plan writes. */
	async function repository() {
		const dir = await tempDir();
		const git = (...args: string[]) =>
			execFileSync("git", args, { cwd: dir, stdio: "pipe" });
		const write = (file: string, text: string) =>
			writeFile(path.join(dir, file), text);
		git("init", "-q", "-b", "main");
		await write(".gitignore", "ignored.txt\n");
		await write("committed.txt", "old");
		await write("changed.txt", "old");
		git("add", "-A");
		git(
			"-c",
			"user.name=Test",
			"-c",
			"user.email=test@example.com",
			"commit",
			"-q",
			"--no-gpg-sign",
			"-m",
			"Start",
		);
		await write("changed.txt", "edited");
		await write("untracked.txt", "old");
		await write("ignored.txt", "old");
		return dir;
	}

	const plan = (dir: string, ...files: string[]) => {
		const made = new Plan(dir);
		for (const file of files) made.write(file, "new");
		return made;
	};

	it("warns before replacing files git couldn't bring back", async () => {
		const dir = await repository();
		const { ctx, warned } = context(dir);
		await runAddPlan(
			plan(dir, "committed.txt", "changed.txt", "untracked.txt", "ignored.txt"),
			{ force: true, dryRun: true },
			ctx,
		);
		expect(warned).toEqual([
			"Warning: changed.txt has changes that aren't committed, so you can't undo replacing it. Commit the changes first.",
			"Warning: untracked.txt isn't committed, so you can't undo replacing it. Commit it first.",
		]);
	});

	it("leaves out the advice to commit first when --force replaces right away", async () => {
		const dir = await repository();
		const { ctx, warned } = context(dir);
		await runAddPlan(plan(dir, "changed.txt"), { force: true }, ctx);
		expect(warned).toEqual([
			"Warning: changed.txt has changes that aren't committed, so you can't undo replacing it.",
		]);
	});

	it("warns before it asks, when the folder isn't in a git repository", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "a.txt"), "old");
		await writeFile(path.join(dir, "b.txt"), "old");
		const { ctx, warned, prompter } = context(dir, new FakePrompter());
		let warnedWhenAsked: string[] = [];
		prompter.choose = async () => {
			warnedWhenAsked = [...warned];
			return "no";
		};
		await runAddPlan(plan(dir, "a.txt", "b.txt"), {}, ctx);
		expect(warnedWhenAsked).toEqual([
			"Warning: this folder isn't in a git repository, so you can't undo replacing a.txt and b.txt. Run git init and commit your files first.",
		]);
	});

	it("doesn't warn when it replaces nothing", async () => {
		const dir = await tempDir();
		await writeFile(path.join(dir, "old.txt"), "old");
		const { ctx, warned } = context(dir);
		await runAddPlan(plan(dir, "old.txt", "new.txt"), {}, ctx);
		expect(warned).toEqual([]);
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
