// Records what bartleby init and bartleby add icon print and write, for the
// Try it demo on Bartleby's page, and writes it to site/demo-data.js.
// Run it with: npm run demo:record (it builds Bartleby first).
// test/website/demo-data.test.ts fails when site/demo-data.js is out of date.
//
// The commands run in a temporary directory with the demo's sample values. The
// sample values are then swapped for markers such as %name%, and demo.js
// puts in the values someone types on the page.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import MarkdownIt from "markdown-it";
import type { run as runCli } from "../src/cli.js";
import type { Context } from "../src/context.js";
import type { Prompter, SelectQuestion } from "../src/prompter.js";

type Run = typeof runCli;

/** The demo's sample values: the form's first values in site/index.md and site/demo.js. */
const SAMPLE = {
	name: "lantern",
	tagline: "A quiet reader for your RSS feeds.",
	initial: "L",
	accent: "teal",
};

/** What init asks for in a terminal and the demo doesn't. */
const ASKED = [
	"--add",
	"readme,changelog,github,site",
	"--name",
	SAMPLE.name,
	"--author",
	"Suzen Fylke",
	"--author-website",
	"https://suzenfylke.com",
	"--repository",
	"https://github.com/codesue/demo",
	"--site-url",
	"https://codesue.github.io/demo/",
	"--registries",
	"none",
	"--topics",
	"",
];

/** Another initial and accent, for add icon runs that change them. */
const OTHER = { initial: "K", accent: "coral" };

/** A hex color too dark for the letter, for the question about contrast. */
const DARK = "#333333";

/** A fixed date, so the data doesn't change with the year. */
const NOW = new Date(2026, 11, 15);

/** Short labels for the guidance comments in README.md, by the section they're in. The one under the title has no section. */
const README_LABELS: Record<string, string> = {
	"": "what it does, who it's for, and why you made it",
	Install: "how to install it",
	Usage: "the smallest real example",
};

/**
 * Answers every yes-or-no question with `answer`, except a question about the
 * file `keeps`, which is always No. Records those questions. A new project gets
 * no license, which is where that question starts.
 */
class Answers implements Prompter {
	readonly interactive = true;
	readonly asked: string[] = [];
	readonly answer: boolean;
	readonly keeps: string | undefined;

	constructor(answer: boolean, keeps?: string) {
		this.answer = answer;
		this.keeps = keeps;
	}

	async choose(question: { message: string }) {
		this.asked.push(question.message);
		const isKept = question.message.startsWith(`${this.keeps} `);
		return this.answer && !isKept ? "yes" : "no";
	}

	startSteps() {}

	endSteps() {}

	text(question: { flag: string }): Promise<never> {
		throw new Error(
			`The demo script didn't expect a question for ${question.flag}.`,
		);
	}

	async select<T extends string>(question: SelectQuestion<T>): Promise<T> {
		if (question.flag === "--license" && question.initialValue)
			return question.initialValue;
		throw new Error(
			`The demo script didn't expect a question for ${question.flag}.`,
		);
	}

	multiselect(question: { flag: string }): Promise<never> {
		throw new Error(
			`The demo script didn't expect a question for ${question.flag}.`,
		);
	}
}

interface Output {
	code: number;
	stdout: string[];
	stderr: string[];
	asked: string[];
}

/** The lines of `text`, with the blank ones between them. */
const lines = (text: string) => (text === "" ? [] : text.trimEnd().split("\n"));

/** What the demo shows for one command, dry and for real. */
interface Report {
	done: string[];
	dryRun: string[];
}

export interface DemoData {
	init: Record<
		"plain" | "licensed",
		{
			/** One line per file, in the order init writes them. */
			files: Report;
			/** The lines after the files: tips and next steps. */
			notes: Report;
			/** Each file's path and contents, in the order init writes them. */
			contents: { path: string; text: string }[];
			/** README.md as HTML, with a tag for each part to fill in. */
			readme: string;
		}
	>;
	/** init with the name of a project that's already there, and No as the answer. */
	taken: { question: string; report: string[] };
	icon: {
		/** The icon files, in the order add icon writes them. */
		paths: string[];
		/** The first run, which writes the icon files. */
		first: Report;
		/** A run in a directory that isn't a project yet, which also writes bartleby.toml. */
		alone: Report & { toml: string };
		/** A run with the same values, which leaves them as they are. */
		same: Report;
		/** A run with a changed initial, accent, or both. */
		replace: Record<
			"initial" | "accent" | "both",
			{
				questions: string[];
				replaced: string[];
				/** What it prints if you keep each file, which stops the command. */
				kept: string[];
				dryRun: string[];
			}
		>;
		/** The bartleby.toml line for the first run, by which settings changed. */
		config: Record<"none" | "initial" | "accent" | "both", Report>;
		/** The same for a later run, when icons_directory is already saved. */
		laterConfig: Record<"none" | "initial" | "accent" | "both", Report>;
		/** The line the first run adds to bartleby.toml. */
		savedDirectory: string;
		/** favicon.svg, with the path shortened. */
		svg: string;
		/** The warning for a hard-to-read accent, with %fill% and %ratio%. */
		lowContrast: string;
	};
	/** Each error's lines, with %value% for the value that was wrong. */
	errors: Record<
		"accent" | "initial" | "notInFont" | "path" | "tagline",
		string[]
	>;
}

/** Runs one command in `cwd`, failing unless it exits with `code`. */
async function bartleby(
	run: Run,
	argv: string[],
	cwd: string,
	{
		answer = false,
		keeps,
		code = 0,
	}: { answer?: boolean; keeps?: string; code?: number } = {},
): Promise<Output> {
	let stdout = "";
	let stderr = "";
	const prompter = new Answers(answer, keeps);
	const ctx: Context = {
		cwd,
		prompter,
		stdout: { write: (text: string) => (stdout += text) },
		stderr: { write: (text: string) => (stderr += text) },
		now: NOW,
	};
	const exit = await run(argv, ctx);
	if (exit !== code)
		throw new Error(
			`bartleby ${argv.join(" ")} exited with ${exit}, not ${code}:\n${stderr}`,
		);
	return {
		code: exit,
		stdout: lines(stdout),
		stderr: lines(stderr),
		asked: prompter.asked,
	};
}

/** Replaces every `from` with `to`, failing if there's none to replace. */
function swap(text: string, from: string | RegExp, to: string): string {
	const found =
		typeof from === "string" ? text.includes(from) : from.test(text);
	if (!found) throw new Error(`Expected ${from} in:\n${text}`);
	return typeof from === "string"
		? text.replaceAll(from, to)
		: text.replace(from, to);
}

/** The sample name and tagline as markers, wherever they are. */
function markSample(text: string): string {
	return text
		.replaceAll(SAMPLE.name, "%name%")
		.replaceAll(SAMPLE.tagline, "%tagline%");
}

/**
 * A line of the next steps, with %path% for the directory in `cd` and
 * %description% for the tagline in `gh repo edit`, because init quotes them
 * for the shell there.
 */
function markNote(line: string): string {
	return markSample(line)
		.replace(/^( {2})?cd %name%$/, "$1cd %path%")
		.replace("'%tagline%'", "%description%");
}

/** Where init saves its steps, with the same commands it prints. */
const SETUP_FILE = ".bartleby/next-steps/setup.md";

/** A file's contents with markers for the sample values, the year, and the version. */
function markFile(file: string, text: string, version: string): string {
	let marked = markSample(text);
	if (file === SETUP_FILE) marked = text.split("\n").map(markNote).join("\n");
	if (file === "bartleby.toml") {
		marked = swap(marked, /^initial = "L"$/m, 'initial = "%initial%"');
		marked = swap(marked, /^accent = "teal"$/m, 'accent = "%accent%"');
	}
	// The workflow runs a range of Bartleby versions, such as ^0.2.0, which
	// demo.js works out from the page's version, so the data doesn't change
	// with each version.
	if (file === ".github/workflows/pages.yml") {
		const [major, minor] = version.split(/[.-]/);
		const range = `^${major}.${minor}.0`;
		marked = swap(marked, ` ${range} `, " %range% ");
		marked = swap(marked, `bartleby@${range} `, "bartleby@%range% ");
	}
	return marked.replaceAll(String(NOW.getFullYear()), "%year%");
}

/**
 * README.md as the demo shows it: rendered, with a tag for each part to fill
 * in, and a muted tagline under the title.
 */
function readmeHtml(markdown: string): string {
	let section = "";
	const filled = markdown
		.split("\n")
		.map((line) => {
			if (line.startsWith("## ")) section = line.slice(3);
			if (!line.startsWith("<!--")) return line;
			const label = README_LABELS[section];
			if (!label)
				throw new Error(
					`README.md has guidance under "${section}" that the demo has no label for. Add one to README_LABELS.`,
				);
			return `{{${label}}}`;
		})
		.join("\n");
	return new MarkdownIt()
		.render(filled)
		.replace(/<p>(\{\{[^}]+\}\})<\/p>/g, '<p><span class="tag">$1</span></p>')
		.replace(/(<\/h1>\n)<p>/, '$1<p class="sub">')
		.replace(/href="LICENSE"/, 'href="#"')
		.trimEnd();
}

/** The path after "Wrote" or "Would write" in a report line, inside `directory`. */
function writtenPath(line: string, directory: string): string {
	const match = line.match(
		new RegExp(`^(?:Wrote|Would write) ${directory}/(\\S+)`),
	);
	if (!match?.[1]) throw new Error(`Expected a written file in: ${line}`);
	return match[1];
}

/** A new temporary directory for one run. */
async function directory(made: string[]): Promise<string> {
	const dir = await mkdtemp(path.join(tmpdir(), "bartleby-demo-"));
	made.push(dir);
	return dir;
}

async function newProject(
	run: Run,
	made: string[],
	license: boolean,
	version: string,
) {
	const argv = [
		"init",
		SAMPLE.name,
		"--tagline",
		SAMPLE.tagline,
		"--accent",
		SAMPLE.accent,
		"--initial",
		SAMPLE.initial,
		...ASKED,
		...(license ? ["--license", "MIT"] : []),
	];
	const cwd = await directory(made);
	const dry = await bartleby(run, [...argv, "--dry-run"], cwd);
	const done = await bartleby(run, argv, cwd);
	const count = done.stdout.findIndex((line) => !line.startsWith("Wrote "));
	const paths = done.stdout
		.slice(0, count)
		.map((line) => writtenPath(line, SAMPLE.name));
	const contents = [];
	for (const file of paths) {
		const text = await readFile(path.join(cwd, SAMPLE.name, file), "utf8");
		contents.push({ path: file, text: markFile(file, text, version) });
	}
	const readme = contents.find((file) => file.path === "README.md");
	if (!readme) throw new Error("init wrote no README.md.");
	return {
		cwd,
		project: path.join(cwd, SAMPLE.name),
		argv,
		data: {
			files: {
				done: done.stdout.slice(0, count).map(markSample),
				dryRun: dry.stdout.slice(0, count).map(markSample),
			},
			notes: {
				done: done.stdout.slice(count).map(markNote),
				dryRun: dry.stdout.slice(count).map(markNote),
			},
			contents,
			readme: readmeHtml(readme.text),
		},
	};
}

const icon = (initial: string, accent: string) => [
	"add",
	"icon",
	"--initial",
	initial,
	"--accent",
	accent,
];

const VARIANTS = {
	none: icon(SAMPLE.initial, SAMPLE.accent),
	initial: icon(OTHER.initial, SAMPLE.accent),
	accent: icon(SAMPLE.initial, OTHER.accent),
	both: icon(OTHER.initial, OTHER.accent),
};

/** Runs bartleby init and add icon, and returns what the demo shows. */
export async function demoData(run: Run): Promise<DemoData> {
	const pkg = JSON.parse(
		await readFile(new URL("../package.json", import.meta.url), "utf8"),
	) as { version: string };
	const made: string[] = [];
	try {
		const plain = await newProject(run, made, false, pkg.version);
		const licensed = await newProject(run, made, true, pkg.version);
		const fresh = async () =>
			(await newProject(run, made, false, pkg.version)).project;

		const taken = await bartleby(run, plain.argv, plain.cwd);
		const [takenQuestion] = taken.asked;
		if (!takenQuestion) throw new Error("init didn't ask about the files.");

		// The first add icon after init, for each setting it changes.
		const config = {} as DemoData["icon"]["config"];
		const laterConfig = {} as DemoData["icon"]["laterConfig"];
		let first: Report | undefined;
		let savedDirectory: string | undefined;
		let paths: string[] = [];
		let svg = "";
		for (const [variant, argv] of Object.entries(VARIANTS)) {
			const project = await fresh();
			const dry = await bartleby(run, [...argv, "--dry-run"], project);
			const done = await bartleby(run, argv, project);
			config[variant as keyof typeof VARIANTS] = {
				done: done.stdout.slice(-1),
				dryRun: dry.stdout.slice(-1),
			};
			if (variant !== "none") continue;
			first = {
				done: done.stdout.slice(0, -1),
				dryRun: dry.stdout.slice(0, -1),
			};
			const toml = await readFile(path.join(project, "bartleby.toml"), "utf8");
			savedDirectory = lines(toml).find((line) =>
				line.startsWith("icons_directory"),
			);
			paths = first.done.map((line) => line.replace(/^Wrote /, ""));
			const file = paths.find((p) => p.endsWith(".svg"));
			if (!file) throw new Error("add icon wrote no SVG.");
			const text = await readFile(path.join(project, file), "utf8");
			svg = swap(
				swap(text, /fill="#[0-9a-f]{6}"/, 'fill="%fill%"'),
				/ d="M[^"]*"/,
				' d="M…"',
			);
		}
		if (!first) throw new Error("add icon made no first run.");
		if (!savedDirectory) throw new Error("add icon saved no directory.");

		// add icon again, with the same values.
		const project = await fresh();
		await bartleby(run, VARIANTS.none, project);
		const sameDry = await bartleby(
			run,
			[...VARIANTS.none, "--dry-run"],
			project,
		);
		const same = await bartleby(run, VARIANTS.none, project);
		laterConfig.none = {
			done: same.stdout.slice(-1),
			dryRun: sameDry.stdout.slice(-1),
		};

		// add icon again, with other values: dry, then keeping, then replacing.
		const replace = {} as DemoData["icon"]["replace"];
		for (const variant of ["initial", "accent", "both"] as const) {
			const argv = VARIANTS[variant];
			const project = await fresh();
			await bartleby(run, VARIANTS.none, project);
			const dry = await bartleby(run, [...argv, "--dry-run"], project);
			const kept: string[] = [];
			for (const keeps of paths) {
				const options = { answer: true, keeps };
				kept.push(...(await bartleby(run, argv, project, options)).stdout);
			}
			const replaced = await bartleby(run, argv, project, { answer: true });
			laterConfig[variant] = {
				done: replaced.stdout.slice(-1),
				dryRun: dry.stdout.slice(-1),
			};
			const icons = (output: Output) => output.stdout.slice(0, paths.length);
			replace[variant] = {
				questions: replaced.asked,
				replaced: icons(replaced),
				kept,
				dryRun: icons(dry),
			};
		}

		// A dark accent, and values add icon can't use.
		const dark = await bartleby(
			run,
			icon(SAMPLE.initial, DARK),
			await fresh(),
			{ answer: true },
		);
		const [question] = dark.asked;
		if (!question) throw new Error("add icon didn't ask about the contrast.");
		const lowContrast = swap(
			swap(question, DARK, "%fill%"),
			/\d+\.\d:1, below/,
			"%ratio%:1, below",
		);
		const error = async (value: string, argv: string[]) =>
			(await bartleby(run, argv, project, { code: 2 })).stderr.map((line) =>
				line.replaceAll(value, "%value%"),
			);
		const notInFont = (
			await bartleby(run, icon("Ж", SAMPLE.accent), project, { code: 1 })
		).stderr.map((line) => line.replaceAll("Ж", "%value%"));

		// add icon in a directory that isn't a project yet.
		const alone = icon(SAMPLE.initial, SAMPLE.accent);
		const aloneDir = await directory(made);
		const aloneDry = await bartleby(run, [...alone, "--dry-run"], aloneDir);
		const aloneDone = await bartleby(run, alone, aloneDir);
		const toml = await readFile(path.join(aloneDir, "bartleby.toml"), "utf8");

		// init with an empty path or tagline, as the demo passes an empty field.
		const empty = async (argv: string[]) =>
			(await bartleby(run, argv, await directory(made), { code: 2 })).stderr;
		const withTagline = (tagline: string) => {
			const argv = [...plain.argv];
			argv[argv.indexOf("--tagline") + 1] = tagline;
			return argv;
		};
		const emptyPath = await empty(["init", "", ...plain.argv.slice(2)]);
		const emptyTagline = await empty(withTagline(""));

		return {
			init: { plain: plain.data, licensed: licensed.data },
			taken: { question: markSample(takenQuestion), report: taken.stdout },
			icon: {
				paths,
				first,
				alone: {
					done: aloneDone.stdout,
					dryRun: aloneDry.stdout,
					toml: markFile("bartleby.toml", toml, pkg.version),
				},
				same: {
					done: same.stdout.slice(0, -1),
					dryRun: sameDry.stdout.slice(0, -1),
				},
				replace,
				config,
				laterConfig,
				savedDirectory,
				svg,
				lowContrast,
			},
			errors: {
				accent: await error("nope", icon(SAMPLE.initial, "nope")),
				initial: await error("LL", icon("LL", SAMPLE.accent)),
				notInFont,
				path: emptyPath,
				tagline: emptyTagline,
			},
		};
	} finally {
		await Promise.all(
			made.map((dir) => rm(dir, { recursive: true, force: true })),
		);
	}
}

/** site/demo-data.js: the data as JSON, which demo.js reads from window.BARTLEBY_DEMO. */
export function demoScript(data: DemoData): string {
	return [
		"// Written by scripts/demo-data.ts. Don't edit it: run npm run demo:record instead.",
		`window.BARTLEBY_DEMO = ${JSON.stringify(data, null, "\t")};`,
		"",
	].join("\n");
}

export const DEMO_FILE = new URL("../site/demo-data.js", import.meta.url);

if (import.meta.main) {
	// The built CLI, because Node can't run src/ without a build.
	const cli: { run: Run } = await import(
		new URL("../dist/cli.js", import.meta.url).href
	);
	await writeFile(DEMO_FILE, demoScript(await demoData(cli.run)));
	console.log("Wrote site/demo-data.js");
}
