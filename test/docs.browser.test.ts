// Docs pages in a browser: docs-search.js, docs.js for the contents, and the
// parts of docs.css that depend on scrolling.
import { expect, it } from "vitest";
import { inEachBrowser } from "./browser.js";
import { cli } from "./helpers.js";
import { project, read, write } from "./project.js";

/** Builds docs with a first page, an Install page, and as many others as `more`. */
async function docs(more = 1): Promise<string> {
	const dir = await project();
	const names = Array.from({ length: more }, (_, i) => `page-${i + 1}`);
	const list = names.map((name) => `- [The ${name}](${name}.md)\n`).join("");
	await write(dir, {
		"docs/index.md": `# Get started\n\n## Light it\n\nLight the lantern.\n\n## Next steps\n\n${"Trim the wick.\n\n".repeat(40)}## Contents\n\n- [Install](install.md)\n${list}`,
		"docs/install.md": "# Install\n\n## On a Mac\n\nDownload the oil.\n",
		...Object.fromEntries(
			names.map((name) => [`docs/${name}.md`, `# The ${name}\n\nText.\n`]),
		),
	});
	expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
	return dir;
}

const PHONE = { viewport: { width: 390, height: 700 } };
const DESKTOP = { width: 1280, height: 700 };

inEachBrowser("docs-search.js", (open) => {
	it("finds a page from a typo, and opens it with Enter", async () => {
		const page = await open(await docs(), "docs/");
		await page.keyboard.press("ControlOrMeta+k");
		// Two letters are swapped in "download".
		await page.keyboard.type("donwload");
		const results = page.locator(".docs-search li a");
		await expect
			.poll(() => results.allTextContents())
			.toEqual(["Install: On a Mac"]);
		await page.keyboard.press("Enter");
		await page.waitForURL("**/docs/install/#on-a-mac");
	});

	it("closes when a result is on the page you're on", async () => {
		const page = await open(await docs(), "docs/");
		const search = page.getByRole("button", { name: "Search", exact: true });
		// The shortcut depends on the computer. It isn't part of the button's name.
		expect(await search.locator("kbd").textContent()).toMatch(/^(⌘|Ctrl\+)K$/);
		await search.click();
		await page.keyboard.type("wick");
		await page
			.getByRole("link", { name: "Getting started: Next steps" })
			.click();
		await page.waitForURL("**/docs/#next-steps");
		expect(await page.locator(".docs-search").isVisible()).toBe(false);
	});

	it("stays in place on a phone, and opens a result below the header", async () => {
		const page = await open(await docs(), "docs/", PHONE);
		const search = page.getByRole("button", { name: "Search" });
		const before = await search.boundingBox();
		await page.evaluate("scrollTo(0, document.body.scrollHeight)");
		await expect.poll(() => page.evaluate("scrollY")).toBeGreaterThan(0);
		expect(await search.boundingBox()).toEqual(before);

		await search.click();
		await page.keyboard.type("wick");
		await page
			.getByRole("link", { name: "Getting started: Next steps" })
			.click();
		await page.waitForURL("**/docs/#next-steps");
		const header = await page.locator(".docs-side").boundingBox();
		const heading = await page.locator("#next-steps").boundingBox();
		if (!header || !heading)
			throw new Error("The page has no header or heading");
		expect(heading.y).toBeGreaterThanOrEqual(header.y + header.height);
	});

	it("keeps Search and Contents in view beside a long name", async () => {
		const dir = await docs();
		const name = "Lantern".repeat(12);
		const index = await read(dir, "site/index.md");
		await write(dir, { "site/index.md": index.replace("# Demo", `# ${name}`) });
		expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
		const page = await open(dir, "docs/", PHONE);
		expect(await page.locator(".docs-name").textContent()).toBe(name);
		const menu = await page
			.getByRole("button", { name: "Contents" })
			.boundingBox();
		if (!menu) throw new Error("The page has no Contents button");
		// The width without the scroll bar, which takes up space on Linux.
		const width = await page.evaluate<number>(
			"document.documentElement.clientWidth",
		);
		expect(menu.x + menu.width).toBeLessThanOrEqual(width);
		// Nothing, such as the name in the footer, makes the page scroll sideways.
		// On Linux, this width can be less, without the room kept for a scroll bar.
		expect(
			await page.evaluate("document.documentElement.scrollWidth"),
		).toBeLessThanOrEqual(width);
	});

	it("shows a message when nothing matches, or when the text doesn't load", async () => {
		const page = await open(await docs(), "docs/");
		const message = page.locator(".docs-search [role=status]");
		const text = "**/_bartleby/search.json";
		await page.route(text, (route) => route.abort());
		await page.getByRole("button", { name: "Search" }).click();
		await expect
			.poll(() => message.textContent())
			.toContain("Could not load search.");

		// Opening it again tries again.
		await page.unroute(text);
		await page.keyboard.press("Escape");
		await page.getByRole("button", { name: "Search" }).click();
		await page.keyboard.type("zebra");
		await expect
			.poll(() => message.textContent())
			.toBe('No results for "zebra".');

		// With more than one word, fewer can help.
		await page.keyboard.type(" wick");
		await expect
			.poll(() => message.textContent())
			.toBe('No results for "zebra wick". Try fewer words.');
	});
});

inEachBrowser("docs.js", (open) => {
	it("starts a long list of contents at the page you're on", async () => {
		// The last page's link is the first to go out of view if the list gets shorter.
		const page = await open(await docs(60), "docs/page-60/", {
			viewport: DESKTOP,
		});
		const current = page.locator(".docs-contents [aria-current]");
		await expect
			.poll(async () => {
				const box = await current.boundingBox();
				if (!box) return false;
				return box.y > 0 && box.y + box.height <= DESKTOP.height;
			})
			.toBe(true);
	});

	it("closes the contents card when the window gets wide enough for the list", async () => {
		const page = await open(await docs(), "docs/", PHONE);
		await page.getByRole("button", { name: "Contents" }).click();
		const card = page.locator(".docs-contents:popover-open");
		await expect.poll(() => card.count()).toBe(1);
		await page.setViewportSize(DESKTOP);
		await expect.poll(() => card.count()).toBe(0);
	});
});

inEachBrowser("docs.css", (open) => {
	it("keeps the lists in place at the bottom of a page, beside the footer", async () => {
		const page = await open(await docs(60), "docs/", { viewport: DESKTOP });
		const lists = page.locator(".docs-name, .docs-contents, .docs-here");
		const tops = () =>
			lists.evaluateAll((all) =>
				all.map((list) => list.getBoundingClientRect().top),
			);
		const before = await tops();
		expect(before).toHaveLength(3);
		await page.evaluate("scrollTo(0, document.body.scrollHeight)");
		await expect.poll(() => page.evaluate("scrollY")).toBeGreaterThan(0);
		// The browser rounds how far it scrolls, so they can be off by part of a pixel.
		for (const [i, top] of (await tops()).entries())
			expect(top).toBeCloseTo(before[i] ?? 0, 0);

		const text = await page.locator(".docs-text").boundingBox();
		const footer = await page.locator(".site-footer").boundingBox();
		if (!text || !footer) throw new Error("The page has no text or footer");
		expect(footer.x).toBe(text.x);
		expect(footer.width).toBe(text.width);
		expect(footer.y + footer.height).toBeLessThanOrEqual(DESKTOP.height);
	});
});
