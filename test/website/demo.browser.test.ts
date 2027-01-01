// Runs site/demo.js: the Try it demo, The look, and the voice checker on
// Bartleby's page. What the demo should print comes from the recording that's on
// the page. demo-data.test.ts checks that the recording is up to date.
import type { Page } from "playwright";
import { expect, it } from "vitest";
import { inEachBrowser, type Open } from "../browser.js";
import { buildWebsite } from "./build.js";

interface Lines {
	done: string[];
	dryRun: string[];
}

/** The parts of window.BARTLEBY_DEMO that these tests use. */
interface Recording {
	init: { plain: { files: Lines; notes: Lines } };
	icon: {
		first: Lines;
		config: Record<string, Lines>;
		laterConfig: Record<string, Lines>;
		replace: {
			accent: { questions: string[]; replaced: string[]; kept: string[] };
		};
	};
	taken: { question: string; report: string[] };
	errors: { path: string[] };
}

/** Opens the page without the demo's pauses, and waits for its first run to end. */
async function openDemo(open: Open) {
	const page = await open(await buildWebsite(), "", {
		reducedMotion: "reduce",
	});
	const recording = (await page.evaluate("window.BARTLEBY_DEMO")) as Recording;
	await waitForPrompt(page);
	return { page, recording };
}

/** Waits until the command has ended, and the next one shows after the $. */
async function waitForPrompt(page: Page) {
	await expect.poll(() => page.locator("#now").textContent()).toMatch(/^\$ /);
}

/** Runs the command in the form, and returns the lines it printed. */
async function runCommand(
	page: Page,
	answers: ("Replace" | "Keep mine")[] = [],
) {
	const lines = page.locator("#out .l");
	const before = await lines.count();
	await page.getByRole("button", { name: "Run it" }).click();
	for (const answer of answers)
		await page.getByRole("button", { name: answer }).click();
	await waitForPrompt(page);
	return (await lines.allTextContents()).slice(before);
}

inEachBrowser("Bartleby's page", (open) => {
	it("makes a project as it loads, and shows its files", async () => {
		const { page, recording } = await openDemo(open);
		const { files, notes } = recording.init.plain;
		const printed = [...files.done, ...notes.done.filter(Boolean)].map((line) =>
			line
				.replaceAll("%name%", "lantern")
				.replaceAll("%path%", "lantern")
				.replaceAll("%description%", "'A quiet reader for your RSS feeds.'"),
		);
		expect(await page.locator("#out .l").allTextContents()).toEqual([
			'$ bartleby init lantern --tagline "A quiet reader for your RSS feeds." --accent teal --initial L',
			...printed,
		]);

		await page.getByRole("button", { name: "bartleby.toml" }).click();
		expect(await page.locator("#view").textContent()).toContain(
			'name = "lantern"',
		);
	});

	it("waits for the styles if they load late", async () => {
		const { page } = await openDemo(open);
		await page.route("**/_bartleby/bartleby.css", async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 500));
			await route.continue();
		});
		await page.reload();
		await waitForPrompt(page);
	});

	it("asks before it replaces icons, and stops at one you keep", async () => {
		const { page, recording } = await openDemo(open);
		const { first, config, laterConfig, replace } = recording.icon;
		const { questions, replaced, kept } = replace.accent;
		await page.getByRole("radio", { name: "add icon" }).check();
		await page.locator("#f-initial").fill("L");

		// The form starts on coral, and the project's accent is teal.
		expect(await runCommand(page)).toEqual([
			"$ bartleby add icon --initial L --accent coral",
			...first.done,
			...(config.accent?.done ?? []),
		]);

		await page.getByRole("radio", { name: "Moss" }).check();
		expect(await runCommand(page, ["Replace", "Replace", "Replace"])).toEqual([
			"$ bartleby add icon --initial L --accent moss",
			...questions.map((question) => `${question} Yes`),
			...replaced,
			...(laterConfig.accent?.done ?? []),
		]);

		await page.getByRole("radio", { name: "Plum" }).check();
		expect(await runCommand(page, ["Replace", "Keep mine"])).toEqual([
			"$ bartleby add icon --initial L --accent plum",
			`${questions[0]} Yes`,
			`${questions[1]} No`,
			kept[1],
		]);
	});

	it("writes nothing in a dry run, for a name that's taken, or after an error", async () => {
		const { page, recording } = await openDemo(open);
		const files = page.locator("#files");
		const before = await files.innerHTML();

		await page.getByLabel("Dry run").check();
		const { dryRun } = recording.init.plain.files;
		expect((await runCommand(page)).slice(1)).toEqual(
			dryRun.map((line) => line.replaceAll("%name%", "kettle")),
		);

		await page.getByLabel("Dry run").uncheck();
		await page.getByLabel("Name").fill("lantern");
		const { question, report } = recording.taken;
		expect((await runCommand(page)).slice(1)).toEqual([
			`${question.replace("%name%", "lantern")} No`,
			...report,
		]);

		await page.getByLabel("Name").fill("");
		expect((await runCommand(page)).slice(1)).toEqual(recording.errors.path);
		expect(await files.innerHTML()).toBe(before);
	});

	it("shows both themes, and checks the text you type", async () => {
		const { page } = await openDemo(open);
		await page.getByRole("button", { name: "Night" }).click();
		expect(await page.locator("#look-panel.night").count()).toBe(1);
		await page.getByRole("button", { name: "Day" }).click();
		expect(await page.locator("#look-panel.day").count()).toBe(1);

		await page.locator("#vc-in").fill("It simply works 🚀.");
		expect(await page.locator("#vc-hl mark").allTextContents()).toEqual([
			"simply",
			"🚀",
		]);
		await page.getByRole("button", { name: "a plain intro" }).click();
		expect(await page.locator("#vc-out").textContent()).toContain(
			"This reads well",
		);
	});
});
