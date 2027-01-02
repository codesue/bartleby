# How Bartleby works

Every command that writes files works in the same order: it gathers values, plans the files, and then writes them or describes them. When you know that order, you can read any of them.

## From command to files

Take `bartleby add readme`, in `src/commands/add/readme.ts`:

1. **`src/cli.ts` reads the flags.** It defines every command with commander and calls the command's function with the flags and a context. It also rewords commander's own errors, such as the one for an unknown flag, to match Bartleby's.
2. **The command gathers values.** Each value comes from its flag first, then from `bartleby.toml`, then from a question. `src/inputs.ts` has the helpers. Outside a terminal, `checkMissing` reports every missing value at once, with the answers that the questions would have offered. `projectOffers` lists those, and gets each one from the same function in `src/details.ts` as the question does.
3. **The command builds a plan.** A `Plan`, from `src/plan.ts`, lists each file and the contents Bartleby would write there. Bartleby hasn't written anything yet. `init` and most `add` commands leave this step and the next one to `changeSettings`, [which also saves the settings](#settings).
4. **`runPlan` carries it out.** It compares each planned file with what's on disk, asks before replacing a changed file, checks that it can write every file, then writes them. `add`, `init`, and `update` call `runAddPlan`, which also warns you when git couldn't restore a file. With `--dry-run`, it describes them instead, and `--force` adds the lines that would change. If nobody edits the files your command replaces, such as built pages, pass `hideChangedLines` to leave those lines out. If your command can't run again after a write fails partway, pass `startAgain`, so [the error includes what to do](cli.md#when-a-write-fails).

Because every write goes through a plan, a dry run always matches the real run, and we can test every command the same way.

A plan knows four kinds of file:

- `write`: an ordinary file. Bartleby asks before replacing one that differs. If part of the file can change without anyone editing it, such as an action's version, pass a function that keeps that part.
- `update`: `bartleby.toml`. It records the answers you gave, so it changes without asking.
- `addLine`: a file that gains one line, such as `_site/` in `.gitignore`.
- `edit`: a targeted change that `bartleby release` or `bartleby retire` makes, such as the version in `package.json` or the notice in `README.md`. It's also for the steps in `.bartleby/next-steps/`, which only Bartleby writes.

The last three change without asking, and the report lists what changed.

## The context

A command never uses `process.cwd()`, the terminal, or the clock directly. It gets them from a `Context`, in `src/context.ts`: the working directory, a prompter for questions, stdout, stderr, and the current time. `src/bin.ts` passes the real ones, and tests pass fakes.

Before any command except `init` runs, `src/cli.ts` changes the working directory to [the project's directory](cli.md#where-a-command-runs), and makes `--out` a full path. So in those commands, `ctx.cwd` is the project, even if you ran the command in a subdirectory.

## Messages and errors

Every string people see lives in `src/messages/`. Keeping them together lets you review the voice in one place.

Add a new message to the file for its kind:

- `help.ts`: what `--help` prints.
- `questions.ts`: questions, problems with an answer, and the values that an error suggests.
- `report.ts`: what a command did or would do, and the next steps.
- `warnings.ts`: warnings, and how to fix what they're about.
- `checks.ts`: what `bartleby check` prints.
- `errors.ts`: errors.
- `shared.ts`: what more than one of these files uses, such as the links to the guides. It doesn't import from the others, so there are no circular imports.

The rest of the code imports messages from `src/messages.ts`, which exports them by name. A message you add to a group that's already there, such as `report`, needs no change to that file. If you add a new group or helper that other code needs, export it there too.

An error Bartleby expects is a `BartlebyError` with three parts: what happened, why, and what to do next. Create one through `errors` in `src/messages/errors.ts`. To have people run the command again, write "run the command again", and `src/cli.ts` puts in the command's name when it prints the error. Bartleby exits with 0 on success, 1 for an error or a problem that `check` finds, and 2 for wrong usage, such as an unknown flag or a bad flag value.

## Next steps

A command ends with a list of steps, such as the commands that create a repository. Each one is a `Step` from `src/steps.ts`: a sentence, then what goes below it, such as the commands to run or a page to open. `printSteps` prints them.

Some commands [save their steps too](cli.md#next-steps). `release` and `retire` call `planSteps`, which adds the file to the plan, so they work out their steps before Bartleby writes anything. `init` calls `finishSetup`, which prints the steps and saves them, after it writes the project's files.

## Templates

`templates/` holds a Nunjucks template for each file Bartleby writes. A template keeps the real file name plus `.njk`, which Bartleby removes when it writes the file. The suffix matters for one file: npm leaves every `.gitignore` out of a package, but keeps `.gitignore.njk`.

A value a template uses but isn't given is an error, never an empty gap. HTML templates go through `renderHtml`, which escapes every value not marked `| safe`.

## Settings

`src/config.ts` reads and writes `bartleby.toml`. Saving a setting keeps the file's comments, layout, and any keys Bartleby doesn't know. A new file starts with a comment for people and coding agents. Bartleby never updates that comment in a file that exists, so keep the details in the settings guide it links to. When you add a setting, add it to the [settings guide](../settings.md) too. When you rename one before 1.0, say in the changelog how to rename it by hand. We don't keep code for old names.

A command that writes files from settings calls `changeSettings`, in `src/commands/change-settings.ts`, so that [the files and the settings change together](cli.md#when-a-setting-changes). Pass it the new settings and a function that plans the files from a set of settings:

1. **`planChange`, in `compare-settings.ts`, calls your function twice,** with the new settings and with the ones from before. If a file differs between the two plans, it uses a setting that changes. If the file on disk matches the older plan, nobody has edited it. That way, Bartleby needs no copy of what it wrote. Your function can't ask or warn about anything, so get each value from the settings it's given.
2. **`findLeftBehind`, in `left-behind.ts`, does the same for every other file** that Bartleby writes from settings, to find the ones that would still have an old value. `draft` and `retire` call it too.
3. **`runPlan` writes the files,** with `bartleby.toml` last, or stops before it writes any.

`src/commands/project-files.ts` has the function that plans each of these files, because the commands and `findLeftBehind` share them. When a new file uses a setting, plan it there, and add it to `planEverything` in `left-behind.ts`.

## Versions and git

`bartleby release` uses several modules. `src/semver.ts` parses and orders versions, `src/versions.ts` reads and sets them in `package.json`, `package-lock.json`, `pyproject.toml`, and `bartleby.toml`, and `src/changelog.ts` moves Unreleased under the new version.

`src/full-links.ts` changes the links to files in what Bartleby copies from the changelog, because a link such as `docs/settings.md` leads nowhere outside the repository. In release notes, and in posts and newsletters about a release, each one gets the file's full address on GitHub, at the release's tag. A candidate has no tag, so its notes link to the release branch. The changelog keeps its own links. Links in code and HTML stay as they are. When Bartleby can't change a link, such as one to a heading or in a project with no `repository`, it leaves the link alone and warns you.

`src/workflows.ts` reads which workflows in `.github/workflows/` publish to npm or PyPI. `bartleby release` uses it to print which one starts when you push the tag. `add github`, `init`, `update`, and `check` use it to find two workflows that publish to the same registry.

The workflow that `add github` writes links to the [publishing guide](../publishing.md), so update that guide when you change the template.

`src/git.ts` reads the project's git state, and never changes it. What it reads depends on the command:

- **`release`** reads the current branch, whether a release branch exists, and which releases have tags. With no earlier release tag, the package might not be on npm yet, so the steps cover publishing it by hand. Outside a git repository, Bartleby works out the steps from the versions alone.
- **`add`, `init`, and `update`** check whether git could restore a file.
- **`retire`** reads the branch, and whether the final release has a tag and a release branch.
- **Commands that print how to put a project on GitHub** check for an `origin` remote. The question about the repository offers the address of that remote.
- **`init`, `add readme`, `add site`, and `add docs`** read the name in your git settings, to offer it as the author if the project's files don't have one.

`src/github.ts` works out a project's addresses on GitHub from its repository: the page for a release, the GitHub Pages address, and the `you/project` name that gh takes. For a repository that isn't on GitHub, it returns nothing, and the command uses another link or leaves it out.

`src/commands/repository.ts` works out the gh commands that create the project's repository or set its description, website, and topics. `src/topics.ts` knows which topics GitHub accepts.

`src/commands/pages.ts` picks the steps that publish the site, on GitHub Pages or another host, and works out whether someone deleted the Pages workflow.

`src/commands/lock.ts` compares the workflows that a command wrote with the project's lockfile for actions and picks the step to print.

## Adding Bartleby to a project

`bartleby init`, in `src/commands/init.ts`, puts the plans of several `add` commands into one, so one dry run covers them all. `src/details.ts` reads the project's README, `package.json`, and `pyproject.toml`, and the questions offer what it finds. Its functions that start with `likely` work out the other answers that questions offer, such as the site's address.

## Checking and updating a project

`bartleby check` and `bartleby update` share `src/commands/existing.ts`. It builds the same plans as `add`, then keeps only the files the project already has, and the fonts that its `fonts.css` uses. It looks for styles in `styles_directory`, and in the directories `add styles` uses by default. It also reads the project's Bartleby version from the Pages workflow, the only place that records it. `update` changes only that version in the workflow, and `check` compares the rest. In both workflows, `keepActionVersions` in `src/workflows.ts` leaves the versions of actions to the project.

When you add a command under `add`, add its plan to `existing.ts`. Leave out a page for people to edit, such as the one from `add docs`. Also leave out a picture that a project might replace with its own, such as the ones from `add icon` and `add social-preview`.

For `check`, `src/commands/drift.ts` compares `README.md`, `package.json`, `pyproject.toml`, and the license file with `bartleby.toml`, and looks for the lockfile that `publish.yml` needs.

## Warnings a project can ignore

`src/ignored.ts` has the names a project can put in `ignored_warnings`, and reads the setting. `build site` and `check` pass each named warning through `keep`, which counts the ones to leave out. To give a warning a name, add the name to `src/ignored.ts` and to the [settings guide](../settings.md#ignore-a-warning). For which warnings get one, see [Command rules](cli.md#warnings-a-project-can-ignore).

## Fonts

`assets/fonts.css` loads the fonts in `assets/fonts/`. Hanken Grotesk and IBM Plex Mono are split into files by character, so a page downloads only what it needs:

- **Charter** is whole. The WOFF2 file is for pages, and the OTF is for [icons and the social preview](#icons-and-the-social-preview). Until Charter arrives, Android shows headings in Noto Serif, which is wider. `"Charter Fallback"` in `fonts.css` is Noto Serif at 92%, so headings usually break in the same places and the page moves less. Other devices skip it, unless they have Noto Serif. Body text has no fallback like this, because scaling Roboto made more lines move.
- **Hanken Grotesk** has two files for each style. `Latin` is the one most pages need, so the pages that Bartleby builds preload it. `LatinExt` has every other character in the font.
- **IBM Plex Mono** uses IBM's own split files, with IBM's names. "Plex" is a reserved font name, so its license doesn't let us split the font ourselves. We leave out Cyrillic, because the other two fonts don't have it. None of IBM's split files have the combining accents, so in Safari, a letter in code that's stored as two characters, such as `a` and `◌̊`, uses the system's font.

`add styles` writes these files into projects, so their names stay the same after 1.0. If you replace a font with one that has another name, add the old name to `OLD_FONTS` in `src/commands/add/styles.ts`. Don't use an old name for a file with fewer characters, because a page in someone's project might link to it.

### Split Hanken Grotesk again

Do this for a new version of the font, or to move a character to the other file. You need [uv](https://docs.astral.sh/uv/).

1. Get the whole font, as WOFF2. For version 3.013, it's in the tag for Bartleby 0.3.2:

   ```sh
   git show v0.3.2:assets/fonts/HankenGrotesk.woff2 > /tmp/HankenGrotesk.woff2
   ```

2. Make each file:

   ```sh
   uvx --from 'fonttools[woff]==4.65.0' pyftsubset /tmp/HankenGrotesk.woff2 \
     --unicodes='RANGE' --layout-features='*' --name-IDs='*' --notdef-outline \
     --flavor=woff2 --output-file=assets/fonts/HankenGrotesk-PART.woff2
   ```

   Replace `PART` with `Latin` or `LatinExt`, and `RANGE` with that file's `unicode-range` from `assets/fonts.css`. For `Latin`, add the accents to the end of the range: `, U+300-304, U+306-30C, U+30F, U+312, U+31B, U+323, U+326-328, U+335-338`. The comment in `fonts.css` has the reason.

3. Do the same for `HankenGrotesk-Italic`.
4. Look at a page with Swedish, Polish, and Vietnamese text in Chrome and Safari.

## Icons and the social preview

`src/icon.ts` draws the favicon. It reads the initial's outline from the bundled Charter font with opentype.js and writes it into the SVG as a path, so the icon needs no installed fonts. resvg renders the PNGs from that same SVG. `src/tokens.ts` reads the accent colors from `bartleby.css`, so only the CSS defines them.

`src/social-preview.ts` draws the social preview the same way, with its text as paths from Charter. It leaves out any character that Charter doesn't have, so the picture never depends on the fonts a computer has installed. `build site` and `add social-preview` both use the plan in `src/commands/project-files.ts`, so they draw the same picture.

## Docs

`src/docs.ts` turns a project's docs into the parts of their pages: the groups in `index.md`, and each page's title, headings, and HTML. It uses the Markdown parser from `src/site.ts`. `src/search.ts` collects the text that search looks through. `src/commands/build/docs.ts` adds the pages to the plan for `build site`, and `src/commands/build/links.ts` works out where each link goes, on the project page too. `bartleby check` uses the same code to find broken links, empty sections, and the problems in the docs that would stop the build. [The project page](site.md#docs) covers what it builds.

## Add a command

1. Write the command in `src/commands/`. Gather its values, build a `Plan`, and end with `runPlan`, or `runAddPlan` if it can replace a file in a project you already have. `src/commands/add/styles.ts` is the shortest example. If the command's files use settings, end with [`changeSettings`](#settings) instead, as `src/commands/add/changelog.ts` does.
2. Register it in `src/cli.ts`. Wrap it in `writes()` so it takes `--dry-run`, `--force`, and `--no-input`, or in `neverReplaces()` if it has no use for `--force`.
3. Put its help text, report lines, and errors in [the files for each kind](#messages-and-errors) in `src/messages/`. Its line in `bartleby --help` goes in `help.summaries`, in `help.ts`.
4. Add a line for it to the Usage block in `README.md`, and add it to the list in `site/demo.js`, which Bartleby's page shows. Tests fail until you do.
5. Add tests in `test/commands/` and a case in `test/dry-run.test.ts`. If the command can't go on without a value, add a case in `test/inputs.test.ts` too. See [Testing](testing.md).
6. Add a line under Unreleased in `CHANGELOG.md`.

Read [Command rules](cli.md) first, so the new command behaves like the others.

## Add a template

1. Add the file to `templates/`, with `.njk` at the end of its name.
2. Give it sample values in `test/templates.test.ts`, then create its snapshot:

   ```sh
   npm test -- -u
   ```

3. Add it to the package's file list in `test/packed-install.test.ts`, then run:

   ```sh
   npm run test:packed
   ```

## Dependencies

Bartleby depends on these packages:

| Package | What it does |
| --- | --- |
| commander | Parses commands and flags, and writes the help |
| @clack/prompts | Asks questions in a terminal |
| nunjucks | Renders the templates. Its syntax is Jinja's, so a Python tool could use the same templates |
| smol-toml | Reads and writes `bartleby.toml` |
| markdown-it | Turns the Markdown in the project page and the docs into HTML |
| diff | Finds the lines that differ between two files |
| opentype.js | Reads glyph outlines from the bundled Charter font |
| @resvg/resvg-js | Renders the favicon and social preview PNGs from SVG, with no system libraries |

For development, Biome lints and formats code, markdownlint checks Markdown, html-validate checks the built pages, and Vitest runs the tests. We pin Biome and markdownlint to exact versions, so a new rule can't fail CI until we update them. Dependabot checks for updates every week. It leaves `@types/node` on the oldest Node that `engines` allows, so code that needs a newer Node fails to type-check.

Dependabot doesn't read the templates. Before a minor release, compare the actions in the workflow templates with their newest releases.
