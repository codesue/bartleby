// The Copy button that copy-buttons.js adds to each block of code.
import type { Page } from "playwright";
import { expect, it } from "vitest";
import { inEachBrowser } from "./browser.js";
import { cli } from "./helpers.js";
import { project, write } from "./project.js";

/** A page with a block of code, and code in two places that get no button. */
const MARKDOWN = `# Demo

## Usage

\`\`\`js
if (lit) {
	read();
}
\`\`\`

<figure class="wide-figure"><pre><code>part of a picture</code></pre></figure>

<my-demo>
<pre><code>part of a demo</code></pre>
</my-demo>
`;

const CODE = "if (lit) {\n\tread();\n}";

async function site(markdown = MARKDOWN): Promise<string> {
	const dir = await project();
	await write(dir, { "site/index.md": markdown });
	expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
	return dir;
}

/** Puts `writeText` in place of the browser's, so a test never touches the real clipboard. */
async function replaceClipboard(page: Page, writeText: string) {
	await page.evaluate(
		`Object.defineProperty(navigator, "clipboard", { value: { writeText: ${writeText} } })`,
	);
}

/** Scrolls the code to its end, and returns where its text and its button are. */
const MEASURE = `(() => {
	const [pre, button] = document.querySelector(".copyable").children;
	pre.scrollLeft = pre.scrollWidth;
	const text = document.createRange();
	text.selectNodeContents(pre.querySelector("code"));
	return {
		text: text.getBoundingClientRect().toJSON(),
		button: button.getBoundingClientRect().toJSON(),
	};
})()`;

inEachBrowser("copy-buttons.js", (open) => {
	it("puts the button beside the first line, clear of a long one", async () => {
		const line = "a long line of code ".repeat(20);
		const page = await open(
			await site(`# Demo\n\n## Usage\n\n\`\`\`text\n${line}\n\`\`\`\n`),
		);
		const { text, button } = (await page.evaluate(MEASURE)) as Record<
			"text" | "button",
			{ left: number; right: number; top: number; bottom: number }
		>;
		expect(text.right).toBeLessThanOrEqual(button.left);
		expect(button.top).toBeLessThan(text.bottom);
	});

	it("copies the code, and shows a check for a moment", async () => {
		const page = await open(await site());
		await replaceClipboard(page, "async (text) => { window.copied = text; }");
		await page.clock.install();

		// Only the first block gets a button. The others are part of something else.
		const button = page.locator(".copyable > button");
		expect(await button.count()).toBe(1);
		await button.click();
		await expect.poll(() => button.getAttribute("title")).toBe("Copied");
		expect(await page.evaluate("window.copied")).toBe(CODE);

		await page.clock.runFor(2000);
		expect(await button.getAttribute("title")).toBe("Copy");
	});

	it("selects the code if the browser won't copy it", async () => {
		const page = await open(await site());
		await replaceClipboard(page, "async () => { throw new Error(); }");
		const button = page.locator(".copyable > button");
		await button.click();
		await expect.poll(() => button.getAttribute("title")).toBe("Selected");
		const selected = await page.evaluate("getSelection().toString()");
		expect(String(selected).trimEnd()).toBe(CODE);
	});
});
