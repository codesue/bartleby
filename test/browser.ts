// Opens a built site in Chromium and WebKit, for the tests that run its scripts.
import path from "node:path";
import {
	type Browser,
	type BrowserContextOptions,
	chromium,
	type Page,
	webkit,
} from "playwright";
import { afterAll, beforeAll, describe, expect, onTestFinished } from "vitest";
import { SITE_DIRECTORY } from "../src/gitignore.js";
import { serve } from "../src/server.js";

/** Opens the site built in `dir`, at `address` on it, such as docs/. */
export type Open = (
	dir: string,
	address?: string,
	options?: BrowserContextOptions,
) => Promise<Page>;

/**
 * Stops WebKit's tests if its clicks miss, as they can while a Mac's display
 * is asleep. Remove this once Playwright has the fix:
 * https://github.com/microsoft/playwright/issues/44960
 */
async function checkClicks(browser: Browser) {
	const page = await browser.newPage();
	await page.evaluate(
		`addEventListener("mousedown", (event) => { document.title = event.clientX + "," + event.clientY; })`,
	);
	await page.mouse.click(50, 50);
	const clicked = await page.title();
	await page.close();
	if (clicked !== "50,50") {
		throw new Error(
			"Could not run the WebKit tests: clicks miss their target. On a Mac, this can happen while the display is asleep. Wake the display, then run the tests again.",
		);
	}
}

/**
 * Runs `tests` in each browser. A page closes when its test ends, and the test
 * fails if a script on the page threw an error.
 */
export function inEachBrowser(title: string, tests: (open: Open) => void) {
	for (const type of [chromium, webkit]) {
		describe(`${title}, in ${type.name()}`, () => {
			let browser: Browser;
			beforeAll(async () => {
				browser = await type.launch();
				if (type === webkit) await checkClicks(browser);
			});
			afterAll(() => browser?.close());

			tests(async (dir, address = "", options = {}) => {
				const directory = path.join(dir, SITE_DIRECTORY);
				const { server, url } = await serve(directory, "/demo/", { port: 0 });
				const page = await browser.newPage(options);
				// Shorter than the test's limit, so a failure names the step that got stuck.
				page.setDefaultTimeout(10_000);
				const thrown: string[] = [];
				page.on("pageerror", (error) => thrown.push(error.message));
				onTestFinished(async () => {
					await page.close();
					server.close();
					expect(thrown, "Errors from the page's scripts").toEqual([]);
				});
				await page.goto(url + address);
				return page;
			});
		});
	}
}
