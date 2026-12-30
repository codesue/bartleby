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

async function site(): Promise<string> {
	const dir = await project();
	await write(dir, { "site/index.md": MARKDOWN });
	expect((await cli(["build", "site"], { cwd: dir })).code).toBe(0);
	return dir;
}

/** Puts `writeText` in place of the browser's, so a test never touches the real clipboard. */
async function replaceClipboard(page: Page, writeText: string) {
	await page.evaluate(
		`Object.defineProperty(navigator, "clipboard", { value: { writeText: ${writeText} } })`,
	);
}

inEachBrowser("copy-buttons.js", (open) => {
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
