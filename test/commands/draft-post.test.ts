import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { problems, questions } from "../../src/messages.js";
import type { TextQuestion } from "../../src/prompter.js";
import { cli, FakePrompter, noGlobalIgnore, tempDir } from "../helpers.js";

const TITLE = "npm won't ship a file named .gitignore";
const SLUG = "npm-wont-ship-a-file-named-gitignore";
const SHOWN = `dead-letter-office/${SLUG}.md`;
const NEXT =
	"Next: write the post, then move it into your site and set draft to false to publish it.\n";
const NEXT_OUT =
	"Next: write the post, then set draft to false to publish it.\n";
const TIP =
	"To ignore dead-letter-office/ in every project, add it to your global gitignore:\n  mkdir -p ~/.config/git && echo 'dead-letter-office/' >> ~/.config/git/ignore\n";

const flags = ["--description", "Why npm leaves out .gitignore."];
const globallyIgnored = { ...noGlobalIgnore, ignoresDrafts: true };

const read = (...parts: string[]) => readFile(path.join(...parts), "utf8");

/** A project whose .gitignore already ignores dead-letter-office/, so only the post is written. */
async function project() {
	const cwd = await tempDir();
	await writeFile(path.join(cwd, ".gitignore"), "dead-letter-office/\n");
	return { cwd, post: path.join(cwd, SHOWN) };
}

describe("bartleby draft post", () => {
	it("writes the post to dead-letter-office/ as a draft dated today, and has git ignore that folder", async () => {
		const cwd = await tempDir();
		const result = await cli(["draft", "post", TITLE, ...flags], { cwd });
		expect(result).toEqual({
			code: 0,
			stdout: `Wrote ${SHOWN}\nWrote .gitignore (adds dead-letter-office/)\n${TIP}${NEXT}`,
			stderr: "",
		});
		expect(await read(cwd, ".gitignore")).toBe("dead-letter-office/\n");
		expect(await read(cwd, SHOWN)).toBe(
			[
				"---",
				`title: "npm won't ship a file named .gitignore"`,
				"date: 2026-12-15",
				'description: "Why npm leaves out .gitignore."',
				"tags: []",
				"draft: true",
				"---",
				"",
				"<!--",
				"A note: one idea, 150 to 400 words, no headings.",
				"Show the smallest thing that proves it: a command, a snippet or a number.",
				"Then say why it matters, or where it bit you. Stop there.",
				"-->",
				"",
			].join("\n"),
		);
	});

	it("takes --kind, --tags and --date", async () => {
		const { cwd, post } = await project();
		const result = await cli(
			[
				"draft",
				"post",
				TITLE,
				...flags,
				"--kind",
				"essay",
				"--tags",
				" npm, packaging,,npm ",
				"--date",
				"2027-01-02",
			],
			{ cwd },
		);
		expect(result.code).toBe(0);
		const text = await readFile(post, "utf8");
		expect(text).toContain("date: 2027-01-02\n");
		expect(text).toContain('tags: ["npm","packaging"]\n');
		expect(text).toContain("An essay: one claim");
	});

	// Each time is on a different day in UTC, so a post dated in UTC fails.
	it.each([
		["Asia/Tokyo", 16, 0, 30, "2026-12-16"],
		["America/Los_Angeles", 15, 23, 59, "2026-12-15"],
	])(
		"uses the local date, not the UTC one, in %s",
		async (zone, day, hour, minute, date) => {
			const saved = process.env.TZ;
			process.env.TZ = zone;
			try {
				const { cwd, post } = await project();
				const now = new Date(2026, 11, day, hour, minute);
				await cli(["draft", "post", TITLE, ...flags], { cwd, now });
				expect(await readFile(post, "utf8")).toContain(`\ndate: ${date}\n`);
			} finally {
				if (saved === undefined) {
					delete process.env.TZ;
				} else {
					process.env.TZ = saved;
				}
			}
		},
	);

	it("warns about a description over 160 characters, and still writes the post", async () => {
		const { cwd, post } = await project();
		const long = "a".repeat(161);
		const result = await cli(["draft", "post", TITLE, "--description", long], {
			cwd,
		});
		expect(result.code).toBe(0);
		expect(result.stderr).toBe(
			`Warning: the description in ${SHOWN} is 161 characters, over 160, so search results and link previews may cut it off.\n`,
		);
		expect(await readFile(post, "utf8")).toContain(long);

		const exact = await cli(
			["draft", "post", "Another", "--description", "é".repeat(160)],
			{ cwd },
		);
		expect(exact.stderr).toBe("");
	});

	describe("--out", () => {
		it("writes to that folder instead, and leaves .gitignore alone", async () => {
			const cwd = await tempDir();
			const result = await cli(
				["draft", "post", TITLE, ...flags, "--out", "site/posts"],
				{ cwd },
			);
			expect(result).toEqual({
				code: 0,
				stdout: `Wrote site/posts/${SLUG}.md\n${NEXT_OUT}`,
				stderr: "",
			});
			expect(await read(cwd, `site/posts/${SLUG}.md`)).toContain(
				"draft: true\n",
			);
			await expect(read(cwd, ".gitignore")).rejects.toThrow(/ENOENT/);
		});

		it("treats --out dead-letter-office like the default", async () => {
			const cwd = await tempDir();
			const result = await cli(
				["draft", "post", TITLE, ...flags, "--out", "dead-letter-office"],
				{ cwd },
			);
			expect(result.stdout).toBe(
				`Wrote ${SHOWN}\nWrote .gitignore (adds dead-letter-office/)\n${TIP}${NEXT}`,
			);
		});
	});

	describe("ignoring dead-letter-office/", () => {
		it("adds the line to an existing .gitignore, keeping every other line", async () => {
			const cwd = await tempDir();
			await writeFile(path.join(cwd, ".gitignore"), "node_modules/\ndist/");
			const result = await cli(["draft", "post", TITLE, ...flags], { cwd });
			expect(result.stdout).toContain(
				"Updated .gitignore (adds dead-letter-office/)\n",
			);
			expect(await read(cwd, ".gitignore")).toBe(
				"node_modules/\ndist/\ndead-letter-office/\n",
			);
		});

		it("leaves a .gitignore that already ignores it alone, with no tip", async () => {
			const { cwd } = await project();
			await writeFile(path.join(cwd, ".gitignore"), "/dead-letter-office\n");
			const result = await cli(["draft", "post", TITLE, ...flags], { cwd });
			expect(result.stdout).toBe(`Wrote ${SHOWN}\n${NEXT}`);
			expect(await read(cwd, ".gitignore")).toBe("/dead-letter-office\n");
		});

		it("writes no .gitignore when the global gitignore already ignores it", async () => {
			const cwd = await tempDir();
			const result = await cli(["draft", "post", TITLE, ...flags], {
				cwd,
				globalIgnore: globallyIgnored,
			});
			expect(result.stdout).toBe(`Wrote ${SHOWN}\n${NEXT}`);
			await expect(read(cwd, ".gitignore")).rejects.toThrow(/ENOENT/);
		});
	});

	describe("in a terminal", () => {
		it("asks for the title, kind, description and tags, in that order, and not where to write", async () => {
			const { cwd, post } = await project();
			const prompter = new FakePrompter({
				title: TITLE,
				"--kind": "build",
				"--description": "Why npm leaves out .gitignore.",
				"--tags": "npm, packaging",
			});
			const result = await cli(["draft", "post"], { cwd, prompter });
			expect(result.code).toBe(0);
			expect(prompter.asked).toEqual([
				"title",
				"--kind",
				"--description",
				"--tags",
			]);
			const text = await readFile(post, "utf8");
			expect(text).toContain('tags: ["npm","packaging"]\n');
			expect(text).toContain("## Why I built it");
		});

		it("says what each question is for, and rejects a title with no letters or digits", async () => {
			const { cwd } = await project();
			const asked: TextQuestion[] = [];
			const prompter = new FakePrompter({
				title: TITLE,
				"--kind": "note",
				"--description": "D.",
				"--tags": "",
			});
			const text = prompter.text.bind(prompter);
			prompter.text = async (question) => {
				asked.push(question);
				return text(question);
			};
			await cli(["draft", "post"], { cwd, prompter });
			const [title, description, tags] = asked;
			expect(title?.validate?.("日本語")).toBe(problems.noSlug);
			expect(title?.validate?.("  ")).toBe(problems.empty);
			expect(title?.validate?.(TITLE)).toBeUndefined();
			expect(description?.placeholder).toBe(questions.descriptionHint);
			expect(tags?.validate?.("")).toBeUndefined();
			expect(tags?.validate?.("a\nb")).toBe(problems.multiline);
		});
	});

	describe("outside a terminal", () => {
		it("is an error when the title is missing, naming the argument", async () => {
			const result = await cli(["draft", "post", ...flags], {
				cwd: await tempDir(),
			});
			expect(result).toEqual({
				code: 2,
				stdout: "",
				stderr:
					'Missing the title: Bartleby only asks questions when it runs in a terminal.\nPass it after the command, as in bartleby draft post "My title", or run the command in a terminal.\n',
			});
		});

		it("is an error when --description is missing, naming the flag", async () => {
			const result = await cli(["draft", "post", TITLE], {
				cwd: await tempDir(),
			});
			expect(result).toMatchObject({ code: 2, stdout: "" });
			expect(result.stderr).toMatch(/^Missing a value for --description:/);
		});
	});

	describe("errors", () => {
		it("when the title gives an empty file name", async () => {
			const result = await cli(["draft", "post", "日本語", ...flags], {
				cwd: await tempDir(),
			});
			expect(result).toEqual({
				code: 2,
				stdout: "",
				stderr:
					'Could not make a file name from "日本語": it has no letters or digits that can go in a URL.\nUse a title with at least one Latin letter or digit.\n',
			});
		});

		it.each(["2026-02-30", "12/16/2026", "today"])(
			"when --date is %s",
			async (date) => {
				const result = await cli(
					["draft", "post", TITLE, ...flags, "--date", date],
					{ cwd: await tempDir() },
				);
				expect(result).toEqual({
					code: 2,
					stdout: "",
					stderr: `Could not use "${date}" as the date: it should be a real day, written as YYYY-MM-DD.\nPass a date such as 2026-12-16, or leave out --date to use today's.\n`,
				});
			},
		);

		it("when --kind isn't note, build or essay", async () => {
			const result = await cli(
				["draft", "post", TITLE, ...flags, "--kind", "rant"],
				{ cwd: await tempDir() },
			);
			expect(result).toEqual({
				code: 2,
				stdout: "",
				stderr:
					'Could not use "rant" as the kind: Bartleby has guidance for note, build and essay.\nPass --kind note, --kind build or --kind essay.\n',
			});
		});

		it("checks the arguments before asking anything", async () => {
			const prompter = new FakePrompter({});
			const result = await cli(["draft", "post", "--date", "2026-02-30"], {
				cwd: await tempDir(),
				prompter,
			});
			expect(result.code).toBe(2);
			expect(prompter.asked).toEqual([]);
		});
	});

	describe("when the post already exists", () => {
		async function existing(contents: string) {
			const site = await project();
			await cli(["draft", "post", TITLE, ...flags], site);
			await writeFile(site.post, contents);
			return site;
		}

		it("keeps a changed post outside a terminal unless --force is passed", async () => {
			const site = await existing("My words.\n");
			const result = await cli(["draft", "post", TITLE, ...flags], site);
			expect(result.stdout).toBe(
				`Skipped ${SHOWN} (exists; use --force to replace it)\n`,
			);
			expect(await readFile(site.post, "utf8")).toBe("My words.\n");

			const forced = await cli(
				["draft", "post", TITLE, ...flags, "--force"],
				site,
			);
			expect(forced.stdout).toMatch(new RegExp(`^Replaced ${SHOWN} `));
			expect(await readFile(site.post, "utf8")).toContain("draft: true");
		});

		it.each([
			[true, `Replaced ${SHOWN} (adds 13 lines and removes 1 line)\n${NEXT}`],
			[false, `Skipped ${SHOWN} (you chose to keep it)\n`],
		])(
			"asks in a terminal before replacing it (answer: %s)",
			async (answer, stdout) => {
				const site = await existing("My words.\n");
				const message = questions.replace(SHOWN, { added: 13, removed: 1 });
				const prompter = new FakePrompter({ [message]: answer });
				const result = await cli(
					["draft", "post", TITLE, ...flags, "--kind", "note", "--tags", ""],
					{ ...site, prompter },
				);
				expect(prompter.asked).toEqual([message]);
				expect(result.stdout).toBe(stdout);
				expect(await readFile(site.post, "utf8")).toEqual(
					answer ? expect.stringContaining("draft: true") : "My words.\n",
				);
			},
		);
	});
});
