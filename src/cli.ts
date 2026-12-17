// The commander program. `run` takes its context as an argument so tests can
// call it directly; bin.ts calls it with the real terminal.
import { Command, CommanderError, Option } from "commander";
import { addChangelog } from "./commands/add/changelog.js";
import { addGithub } from "./commands/add/github.js";
import { addIcon } from "./commands/add/icon.js";
import { addReadme } from "./commands/add/readme.js";
import { addSite } from "./commands/add/site.js";
import { addStyles } from "./commands/add/styles.js";
import { buildSite } from "./commands/build/site.js";
import {
	draft as draftCommand,
	FLAGS,
	FORMATS,
	type Format,
	TEMPLATES,
} from "./commands/draft/draft.js";
import { newProject } from "./commands/new.js";
import { release } from "./commands/release.js";
import type { Context } from "./context.js";
import {
	BartlebyError,
	CanceledError,
	EXIT_ERROR,
	EXIT_OK,
	EXIT_USAGE,
} from "./errors.js";
import { help, report } from "./messages.js";
import { packageVersion } from "./paths.js";

/** Adds --prefer-not and --force, which every command that writes takes. */
function writes(command: Command): Command {
	return command
		.addOption(new Option("--prefer-not", help.preferNot))
		.addOption(new Option("--force", help.force));
}

export function buildProgram(ctx: Context): Command {
	const program = new Command("bartleby")
		.description(help.program)
		.version(packageVersion(), "-V, --version", help.version)
		.helpOption("-h, --help", help.help)
		.helpCommand(false)
		.showHelpAfterError(help.afterError)
		.configureOutput({
			writeOut: (text) => ctx.stdout.write(text),
			writeErr: (text) => ctx.stderr.write(text),
		})
		.exitOverride();

	const add = program
		.command("add")
		.description(help.add.description)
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
		add
			.command("readme")
			.description(help.add.readme.description)
			.option("--project-name <name>", help.add.readme.name)
			.option("--tagline <text>", help.add.readme.tagline)
			.option("--summary <text>", help.add.readme.summary)
			.option("--author <name>", help.add.readme.author),
	).action(async (options) => {
		await addReadme(options, ctx);
	});

	writes(
		add
			.command("icon")
			.description(help.add.icon.description)
			.argument("[initial]", help.add.icon.initial)
			.option("--accent <name-or-hex>", help.add.icon.accent)
			.option("--out <dir>", help.add.icon.out),
	).action(async (initial: string | undefined, options) => {
		await addIcon(initial, options, ctx);
	});

	writes(
		add.command("changelog").description(help.add.changelog.description),
	).action(async (options) => {
		await addChangelog(options, ctx);
	});

	writes(
		add
			.command("github")
			.description(help.add.github.description)
			.option("--registries <list>", help.add.github.registries),
	).action(async (options) => {
		await addGithub(options, ctx);
	});

	writes(
		add
			.command("site")
			.description(help.add.site.description)
			.option("--project-name <name>", help.add.readme.name)
			.option("--tagline <text>", help.add.readme.tagline)
			.option("--summary <text>", help.add.readme.summary)
			.option("--author <name>", help.add.readme.author)
			.option("--author-website <url>", help.add.site.authorWebsite)
			.option("--initial <letter>", help.add.icon.initial)
			.option("--accent <name-or-hex>", help.add.icon.accent),
	).action(async (options) => {
		await addSite(options, ctx);
	});

	writes(
		program
			.command("new")
			.description(help.new.description)
			.argument("[path]", help.new.path)
			.option("--project-name <name>", help.add.readme.name)
			.option("--tagline <text>", help.add.readme.tagline)
			.option("--summary <text>", help.add.readme.summary)
			.option("--author <name>", help.add.readme.author)
			.option("--author-website <url>", help.add.site.authorWebsite)
			.option("--initial <letter>", help.add.icon.initial)
			.option("--accent <name-or-hex>", help.add.icon.accent)
			.option("--registries <list>", help.add.github.registries)
			.option("--license <id>", help.new.license),
	).action(async (folder: string | undefined, options) => {
		await newProject(folder, options, ctx);
	});

	const build = program
		.command("build")
		.description(help.build.description)
		.helpCommand(false);

	// build replaces its own output without asking, so it takes --prefer-not only.
	build
		.command("site")
		.description(help.build.site.description)
		.addOption(new Option("--prefer-not", help.preferNot))
		.action(async (options) => {
			await buildSite(options, ctx);
		});

	const draft = program
		.command("draft")
		.description(help.draft.description)
		.helpCommand(false);

	// One command per template in each format, such as draft post note, with
	// only the flags that template takes in that format.
	for (const format of FORMATS) {
		const formatCommand = draft
			.command(format)
			.description(help.draft[format].description)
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
			.description(help.release.description)
			.argument("[version]", help.release.version),
	).action(async (version: string | undefined, options) => {
		await release(version, options, ctx);
	});

	return program;
}

/** Runs Bartleby with the given arguments (without `node` and the script) and returns the exit code. */
export async function run(argv: string[], ctx: Context): Promise<number> {
	try {
		await buildProgram(ctx).parseAsync(argv, { from: "user" });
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
		if (error instanceof CanceledError) {
			ctx.stderr.write(`${report.canceled}\n`);
			return EXIT_ERROR;
		}
		throw error;
	}
}
