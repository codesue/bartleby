// The commander program. `run` takes its context as an argument so tests can
// call it directly; bin.ts calls it with the real terminal.
import path from "node:path";
import { Command, CommanderError, type ErrorOptions, Option } from "commander";
import { addChangelog } from "./commands/add/changelog.js";
import { addDocs } from "./commands/add/docs.js";
import { addGithub } from "./commands/add/github.js";
import { addIcon } from "./commands/add/icon.js";
import { addReadme } from "./commands/add/readme.js";
import { addSite } from "./commands/add/site.js";
import { addSocialPreview } from "./commands/add/social-preview.js";
import { addStyles } from "./commands/add/styles.js";
import { buildSite } from "./commands/build/site.js";
import { checkProject } from "./commands/check.js";
import {
	draft as draftCommand,
	FLAGS,
	FORMATS,
	type Format,
	TEMPLATES,
} from "./commands/draft/draft.js";
import { initProject } from "./commands/init.js";
import { newProject } from "./commands/new.js";
import { previewSite } from "./commands/preview/site.js";
import { release } from "./commands/release.js";
import { retire } from "./commands/retire.js";
import { updateProject } from "./commands/update.js";
import { findProject } from "./config.js";
import type { Context } from "./context.js";
import {
	BartlebyError,
	CanceledError,
	EXIT_ERROR,
	EXIT_OK,
	EXIT_USAGE,
	KeptFileError,
	ProblemsFoundError,
} from "./errors.js";
import { errors, help, listWords, report } from "./messages.js";
import { packageVersion } from "./paths.js";
import { NonInteractivePrompter } from "./prompter.js";

/** Adds --dry-run, --force, and --no-input, for a command that can replace a file. */
function writes(command: Command): Command {
	return command
		.addOption(new Option("--dry-run", help.dryRun))
		.addOption(new Option("--force", help.force))
		.addOption(new Option("--no-input", help.noInput));
}

/** Adds --dry-run and --no-input, for a command that writes but never replaces a file. */
function neverReplaces(command: Command): Command {
	return command
		.addOption(new Option("--dry-run", help.dryRun))
		.addOption(new Option("--no-input", help.noInput));
}

/** Adds the flags for the project details in a README, which add readme, add site, add docs, init, and new take. */
function readmeOptions(command: Command): Command {
	return command
		.option("--name <name>", help.add.readme.name)
		.option("--tagline <text>", help.add.readme.tagline)
		.option("--author <name>", help.add.readme.author);
}

/** Adds the README flags and the flags for the project page, which add site, add docs, init, and new take. */
function siteOptions(command: Command): Command {
	return readmeOptions(command)
		.option("--author-website <url>", help.add.site.authorWebsite)
		.option("--repository <url>", help.add.site.repository)
		.option("--site-url <url>", help.add.site.siteUrl)
		.option("--initial <letter>", help.add.icon.initial)
		.option("--accent <name-or-hex>", help.add.icon.accent);
}

/** The commands that start a project, so they use the directory they run in. */
const STARTS_PROJECT = ["new", "init"];

/**
 * Moves `ctx` to the project's directory when the command runs in a directory
 * below it, and prints which project that is. --out stays relative to the
 * directory that the command runs in.
 */
async function useProject(command: Command, ctx: Context): Promise<void> {
	if (STARTS_PROJECT.includes(command.name())) return;
	const startedIn = ctx.cwd;
	const project = await findProject(startedIn);
	if (project === startedIn) return;
	ctx.cwd = project;
	ctx.projectIsAbove = true;
	const { out } = command.opts();
	// An empty --out stays empty, because it's an error.
	if (out?.trim()) command.setOptionValue("out", path.resolve(startedIn, out));
	ctx.stdout.write(`${report.usingProject(project)}\n`);
}

/** "bartleby draft post note" for the command draft post note. */
function fullName(command: Command): string {
	const names = [];
	for (let c: Command | null = command; c; c = c.parent)
		names.unshift(c.name());
	return names.join(" ");
}

/**
 * A commander usage error in Bartleby's words, or undefined for one Bartleby
 * doesn't expect. commander puts the flag or command it means in quotes, and
 * its suggestion in "(Did you mean ...?)".
 */
function usageError(
	command: Command,
	message: string,
	code: string | undefined,
): BartlebyError | undefined {
	const name = fullName(command);
	const quoted = /'([^']*)'/.exec(message)?.[1];
	const similar = /\(Did you mean (.+)\?\)/.exec(message)?.[1];
	if (code === "commander.unknownOption" && quoted)
		return errors.unknownOption(quoted, name, similar);
	if (code === "commander.unknownCommand") {
		const known = command.commands.map((sub) => sub.name());
		const unknown = command.args[0] ?? "";
		return errors.unknownCommand(
			unknown,
			name,
			listWords(known, "or"),
			similar,
		);
	}
	if (code === "commander.optionMissingArgument" && quoted)
		return errors.flagWithoutValue(quoted);
	if (code === "commander.excessArguments") {
		const takes = command.registeredArguments;
		const extra = command.args[takes.length] ?? "";
		return errors.extraArgument(extra, name, takes[0]?.name());
	}
	return undefined;
}

/** A commander Command whose usage errors, such as an unknown flag, are in Bartleby's words. */
class BartlebyCommand extends Command {
	override createCommand(name?: string): Command {
		return new BartlebyCommand(name);
	}

	override error(message: string, options?: ErrorOptions): never {
		const error = usageError(this, message, options?.code);
		return super.error(error ? error.message : message, options);
	}
}

export function buildProgram(outerCtx: Context): Command {
	// Before a command runs, --no-input swaps in a prompter that never asks, and
	// useProject finds the project's directory.
	const ctx: Context = { ...outerCtx };
	const program = new BartlebyCommand("bartleby")
		.description(help.program)
		.version(packageVersion(), "-V, --version", help.version)
		.helpOption("-h, --help", help.help)
		.helpCommand(false)
		.showHelpAfterError(help.afterError)
		.configureOutput({
			writeOut: (text) => ctx.stdout.write(text),
			writeErr: (text) => ctx.stderr.write(text),
		})
		.exitOverride()
		.addHelpText("after", `\n${help.examples.program}\n\n${help.support}`)
		.hook("preAction", async (_program, action) => {
			if (action.opts().input === false)
				ctx.prompter = new NonInteractivePrompter(true);
			await useProject(action, ctx);
		});

	// new writes only into an empty directory.
	neverReplaces(
		siteOptions(
			program
				.command("new")
				.summary(help.summaries.new)
				.description(help.new.description)
				.argument("[path]", help.new.path),
		)
			.option("--registries <list>", help.add.github.registries)
			.option("--topics <list>", help.add.github.topics)
			.option("--license <id>", help.new.license)
			.addHelpText("after", `\n${help.examples.new}`),
	).action(async (directory: string | undefined, options) => {
		await newProject(directory, options, ctx);
	});

	writes(
		siteOptions(
			program
				.command("init")
				.summary(help.summaries.init)
				.description(help.init.description)
				.option("--add <list>", help.init.add),
		)
			.option("--registries <list>", help.add.github.registriesDetected)
			.option("--topics <list>", help.add.github.topics)
			.option("--license <id>", help.init.license)
			.addHelpText("after", `\n${help.examples.init}\n\n${help.commitFirst}`),
	).action(async (options) => {
		await initProject(options, ctx);
	});

	const add = program
		.command("add")
		.summary(help.summaries.add)
		.description(help.add.description)
		.usage("<command> [options]")
		.commandsGroup(help.addHeading)
		.helpCommand(false);

	writes(
		add
			.command("styles")
			.description(help.add.styles.description)
			.option("--out <dir>", help.add.styles.out),
	).action(async (options) => {
		await addStyles(options, ctx);
	});

	writes(
		readmeOptions(
			add.command("readme").description(help.add.readme.description),
		),
	).action(async (options) => {
		await addReadme(options, ctx);
	});

	writes(
		add
			.command("icon")
			.description(help.add.icon.description)
			.option("--initial <letter>", help.add.icon.initial)
			.option("--accent <name-or-hex>", help.add.icon.accent)
			.option("--out <dir>", help.add.icon.out)
			.addHelpText("after", `\n${help.examples.icon}`),
	).action(async (options) => {
		await addIcon(options, ctx);
	});

	writes(
		add
			.command("social-preview")
			.description(help.add.socialPreview.description)
			.option("--name <name>", help.add.socialPreview.name)
			.option("--tagline <text>", help.add.readme.tagline)
			.option("--site-url <url>", help.add.socialPreview.siteUrl)
			.option("--accent <name-or-hex>", help.add.socialPreview.accent)
			.option("--out <dir>", help.add.socialPreview.out)
			.addHelpText("after", `\n${help.examples.socialPreview}`),
	).action(async (options) => {
		await addSocialPreview(options, ctx);
	});

	writes(
		add
			.command("changelog")
			.description(help.add.changelog.description)
			.option("--name <name>", help.add.changelog.name)
			.option("--registries <list>", help.add.github.registriesDetected),
	).action(async (options) => {
		await addChangelog(options, ctx);
	});

	writes(
		add
			.command("github")
			.description(help.add.github.description)
			.option("--repository <url>", help.add.github.repository)
			.option("--registries <list>", help.add.github.registriesDetected)
			.option("--topics <list>", help.add.github.topics),
	).action(async (options) => {
		await addGithub(options, ctx);
	});

	writes(
		siteOptions(add.command("site").description(help.add.site.description)),
	).action(async (options) => {
		await addSite(options, ctx);
	});

	writes(
		siteOptions(add.command("docs").description(help.add.docs.description)),
	).action(async (options) => {
		await addDocs(options, ctx);
	});

	for (const command of [add, ...add.commands])
		command.addHelpText("after", `\n${help.commitFirst}`);

	const build = program
		.command("build")
		.summary(help.summaries.build)
		.description(help.build.description)
		.usage("<command> [options]")
		.commandsGroup(help.buildHeading)
		.helpCommand(false);

	// build replaces its own output without asking, so it takes --dry-run only.
	build
		.command("site")
		.description(help.build.site.description)
		.addOption(new Option("--dry-run", help.dryRun))
		.action(async (options) => {
			await buildSite(options, ctx);
		});

	const preview = program
		.command("preview")
		.summary(help.summaries.preview)
		.description(help.preview.description)
		.usage("<command> [options]")
		.commandsGroup(help.previewHeading)
		.helpCommand(false);

	// preview only reads, so it takes none of the flags for writing.
	preview
		.command("site")
		.description(help.preview.site.description)
		.option("--host", help.preview.site.host)
		.action(async (options) => {
			await previewSite(options, ctx);
		});

	const draft = program
		.command("draft")
		.summary(help.summaries.draft)
		.description(help.draft.description)
		.usage("<format> <template> [options]")
		.commandsGroup(help.formatsHeading)
		.helpCommand(false);

	// One command per template in each format, such as draft post note, with
	// only the flags that template takes in that format.
	for (const format of FORMATS) {
		const formatCommand = draft
			.command(format)
			.description(help.draft[format].description)
			.usage("<template> [options]")
			.commandsGroup(help.templatesHeading)
			.addHelpText("after", `\n${help.examples[format]}`)
			.helpCommand(false);
		for (const template of TEMPLATES) {
			const flags = template.formats[format];
			if (!flags) continue;
			const templateHelp: Partial<Record<Format, string>> =
				help.draft.templates[template.name];
			const command = formatCommand
				.command(template.name)
				.description(templateHelp[format] ?? "");
			for (const flag of flags)
				command.option(FLAGS[flag].syntax, FLAGS[flag].help);
			writes(command).action(async (options) => {
				await draftCommand(format, template.name, options, ctx);
			});
		}
		// After the templates, so only a missing or unknown template shows the list.
		formatCommand.showHelpAfterError(true);
	}

	writes(
		program
			.command("release")
			.summary(help.summaries.release)
			.description(help.release.description)
			.argument("[version]", help.release.version)
			.option("--install-globally", help.release.installGlobally)
			.addHelpText("after", `\n${help.examples.release}`),
	).action(async (version: string | undefined, options) => {
		await release(version, options, ctx);
	});

	// retire only adds to files.
	neverReplaces(
		program
			.command("retire")
			.summary(help.summaries.retire)
			.description(help.retire.description)
			.option("--name <name>", help.retire.name)
			.option("--date <date>", help.retire.date)
			.option("--final-release <version>", help.retire.finalRelease)
			.option("--repository <url>", help.retire.repository)
			.option("--alternative <name>", help.retire.alternative)
			.option("--alternative-url <url>", help.retire.alternativeUrl)
			.addHelpText("after", `\n${help.examples.retire}`),
	).action(async (options) => {
		await retire(options, ctx);
	});

	// check only reads, so it takes none of the flags for writing.
	program
		.command("check")
		.summary(help.summaries.check)
		.description(help.check.description)
		.action(async () => {
			await checkProject(ctx);
		});

	writes(
		program
			.command("update")
			.summary(help.summaries.update)
			.description(help.update.description)
			.addHelpText("after", `\n${help.commitFirst}\n${help.update.freshCopy}`),
	).action(async (options) => {
		await updateProject(options, ctx);
	});

	// After an error in a command, point to that command's help rather than
	// the program's. A draft format already shows its templates instead.
	const pointToHelp = (command: Command) => {
		for (const sub of command.commands) {
			const isFormat = sub.parent === draft;
			if (!isFormat)
				sub.showHelpAfterError(help.afterCommandError(fullName(sub)));
			pointToHelp(sub);
		}
	};
	pointToHelp(program);

	return program;
}

/** The command that `words` name, such as draft post. Fails on one Bartleby doesn't have. */
function findCommand(program: Command, words: string[]): Command {
	let command = program;
	for (const word of words) {
		const known = command.commands;
		// The rest are flags or values, such as the path in new demo.
		if (known.length === 0 || word.startsWith("-")) break;
		const next = known.find((sub) => sub.name() === word);
		if (!next)
			throw errors.unknownCommand(
				word,
				fullName(command),
				listWords(
					known.map((sub) => sub.name()),
					"or",
				),
			);
		command = next;
	}
	return command;
}

/** Runs Bartleby with the given arguments (without `node` and the script) and returns the exit code. */
export async function run(argv: string[], ctx: Context): Promise<number> {
	try {
		const program = buildProgram(ctx);
		// bartleby help draft post does what bartleby draft post --help does. The
		// list of commands leaves it out, because it already shows how to get help.
		if (argv[0] === "help") findCommand(program, argv.slice(1)).help();
		// For a command it doesn't have, commander would show the program's help.
		if (argv.includes("--help") || argv.includes("-h"))
			findCommand(program, argv);
		await program.parseAsync(argv, { from: "user" });
		return EXIT_OK;
	} catch (error) {
		if (error instanceof CommanderError) {
			// Help and --version end with exit code 0; anything else commander rejects is wrong usage.
			return error.exitCode === 0 ? EXIT_OK : EXIT_USAGE;
		}
		if (error instanceof BartlebyError) {
			ctx.stderr.write(`${error.message}\n`);
			return error.exitCode;
		}
		if (error instanceof ProblemsFoundError) return EXIT_ERROR;
		if (error instanceof KeptFileError) {
			const { settings, file, toEdit } = error;
			ctx.stdout.write(`${report.keptFile(settings, file, toEdit)}\n`);
			return EXIT_OK;
		}
		if (error instanceof CanceledError) {
			ctx.stderr.write(`${report.canceled}\n`);
			return EXIT_ERROR;
		}
		throw error;
	}
}
