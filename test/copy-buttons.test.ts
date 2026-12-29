// Keeps copy-buttons.js in step with the names in bartleby.css.
import { describe, expect, it } from "vitest";
import { readAsset } from "../src/paths.js";

const css = (await readAsset("bartleby.css"))
	.toString("utf8")
	.replace(/\/\*[\s\S]*?\*\//g, "");

describe("copy-buttons.js", () => {
	it("makes a box that bartleby.css styles", async () => {
		const script = (await readAsset("copy-buttons.js")).toString("utf8");
		const [, box] = /className = "([a-z-]+)"/.exec(script) ?? [];
		const [, firstLine] = /setProperty\("(--[a-z-]+)"/.exec(script) ?? [];
		expect(css).toContain(`.${box} > button {`);
		expect(css).toContain(`var(${firstLine}, 0ch)`);
	});
});
