import { parse } from "smol-toml";
import { describe, expect, it } from "vitest";
import {
	oldNames,
	renameSettings,
	type Settings,
	updateConfig,
} from "../src/config.js";

describe("renameSettings", () => {
	/** The file's new contents once its settings have their new names. */
	const rename = (text: string) => {
		const config = { raw: parse(text), text };
		return renameSettings(config, oldNames(config)).text;
	};

	it("leaves a setting in a table alone, and one that has both names", () => {
		const inTable = 'name = "Demo"\n\n[tool]\nurl = "https://example.com"\n';
		expect(rename(inTable)).toBe(inTable);
		const both =
			'url = "https://old.example"\npage_url = "https://new.example"\n';
		expect(rename(both)).toBe(both);
	});

	it("rewrites the file when the name's line can't change on its own", () => {
		const text = 'summary = """\nurl = this"""\nurl = "https://example.com"\n';
		expect(parse(rename(text) ?? "")).toEqual({
			summary: "url = this",
			page_url: "https://example.com",
		});
	});
});

/** The file's new contents once `settings` are saved in `text`. */
const save = (text: string, settings: Settings) =>
	updateConfig({ raw: parse(text), text }, settings).contents;

describe("updateConfig", () => {
	it("changes only the lines for changed settings, keeping comments", () => {
		const text = [
			"# My notes",
			'name = "Demo"  # what people see',
			"",
			"# The look",
			"accent = 'moss'",
			'registries = ["npm"]',
			"",
		].join("\n");
		expect(
			save(text, { name: "Lantern", accent: "moss", registries: ["pypi"] }),
		).toBe(
			[
				"# My notes",
				'name = "Lantern"  # what people see',
				"",
				"# The look",
				"accent = 'moss'",
				'registries = [ "pypi" ]',
				"",
			].join("\n"),
		);
	});

	it("adds a new setting after the last one, before any table", () => {
		const text = '# Mine\nname = "Demo"\n\n[tool.other]\nversion = "1"\n';
		expect(save(text, { tagline: "Does a thing." })).toBe(
			'# Mine\nname = "Demo"\ntagline = "Does a thing."\n\n[tool.other]\nversion = "1"\n',
		);
	});

	it("adds a new setting after a last one that spans lines", () => {
		const text = '# Mine\nregistries = [\n\t"npm", # main\n]\n';
		expect(save(text, { name: "Demo" })).toBe(`${text}name = "Demo"\n`);
	});

	it("adds a first setting after the comments at the top", () => {
		expect(save("# Mine\n", { name: "Demo" })).toBe('# Mine\nname = "Demo"\n');
	});

	it("keeps Windows line endings", () => {
		expect(save('# Mine\r\nname = "Demo"\r\n', { name: "Lantern" })).toBe(
			'# Mine\r\nname = "Lantern"\r\n',
		);
	});

	it("changes a value that spans lines, keeping the comments around it", () => {
		const text = [
			"# Mine",
			'summary = """',
			"Two",
			'lines."""',
			"",
			"# In this order",
			"topics = [",
			'\t"cli",',
			'\t"docs",',
			"]",
			"",
			"# The look",
			'accent = "moss" # for now',
			"",
			"[tool.other]",
			'version = "1"',
			"",
		].join("\n");
		expect(save(text, { summary: "One line.", topics: ["cli"] })).toBe(
			[
				"# Mine",
				'summary = "One line."',
				"",
				"# In this order",
				'topics = [ "cli" ]',
				"",
				"# The look",
				'accent = "moss" # for now',
				"",
				"[tool.other]",
				'version = "1"',
				"",
			].join("\n"),
		);
	});

	it("rewrites the file when a setting's line can't change on its own", () => {
		const text = 'summary = """\nname = this"""\nname = "Demo"\n';
		expect(parse(save(text, { name: "Lantern" }))).toEqual({
			summary: "name = this",
			name: "Lantern",
		});
	});
});
