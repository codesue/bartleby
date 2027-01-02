# Command rules

These rules keep the commands consistent, so Bartleby feels like one tool. The README's Usage section lists the commands, and each one's `--help` lists its options.

## Names

- **A command is one plain verb.** The word after it names what you get: `add styles`, `draft post`, `build site`.
- **A name matches what the command does.** Bartleby writes files, drafts text, and prints commands. No command has a name that suggests it publishes, sends, or archives anything. `retire` marks a project as retired in its files, and prints `gh repo archive` for you to run.
- **Values go in flags,** such as `--initial L`, not in positional arguments. The exceptions are the path for `init`, the version for `release`, and the template for `draft`.
- **`--version` is Bartleby's own version.** That's why the release template takes `--release-version`.
- **We write "directory",** not "folder", in setting names, messages, and docs.
- **An empty flag means none if people make up the values,** as in `--tags ""` and `--topics ""`. The word `none` is an ordinary tag or topic, because a post could be about null values. If the values come from a fixed set or format, the word `none` means none, as in `--registries none` and `--final-release none`.
- **A setting's name makes sense on its own.** People read `bartleby.toml` long after they ran the command, so a name has to make the value clear: `site_url`, not `url`, and `retired_on` for a date.

## Flags every command shares

Most commands that write take these three:

- `--dry-run` shows what the command would write, and writes nothing.
- `--force` replaces changed files without asking.
- `--no-input` never asks, even in a terminal.

`build site` takes only `--dry-run`. It replaces its own output in `_site/` without asking, and warns about any other file there. It runs in CI, so it never asks a question.

`preview site` takes only `--host`, which lets other devices on the network open the site. Bartleby doesn't save it, so sharing the site is a choice you make each time. The command writes nothing, and serves whatever is in `_site/`, even if Bartleby didn't build it.

`retire` takes `--dry-run` and `--no-input`, but not `--force`, because it only adds its notice to files, and never replaces one.

`add styles`, `add icon`, and `add social-preview` also take `--out`, which names the directory to write to. They save it as `styles_directory`, `icons_directory`, and `social_preview_directory`, and use it the next time. With no saved directory, they write to `public/` if the project has one. If it doesn't, styles go in `styles/`, icons go in `icons/`, and the social preview goes in `images/`.

Every `draft` command takes `--out` too, but doesn't save it, because where a draft goes is a choice for one run. In `.bartleby/drafts/`, drafts about a release or farewell have a directory of their own, such as `0.2.0/microblog.txt`. With `--out`, what the draft is about goes in the file's name instead, as in `lantern-0-2-0-microblog.txt`, so drafts for two releases can share a directory.

`release` also takes `--install-globally`, for an npm package with a command, which is one with `bin` or `directories.bin` in `package.json`. It saves `install_globally = true`, and the release notes use `npm install -g`. Without the flag or the setting, a release's notes use `npm install`. Bartleby then saves `false` and prints how to change it, but doesn't ask. When `bartleby.toml` also holds the version, main keeps its own copy of the file after a release, so the printed command for main's next dev version includes the flag.

`check` takes none of them, because it writes nothing and asks nothing.

`add docs` takes the flags that `add site` takes, because it adds the project page when there isn't one. In a project with a page, it leaves the page alone and uses only `--name`.

A flag that doesn't apply to a command is an error. Bartleby never quietly ignores one.

## Where a command runs

In a subdirectory of a project, a command works as it does in the project's directory. Bartleby looks for `bartleby.toml` in the current directory, then in each one above it, and uses the nearest. That way, `add icon` can't start a second project by mistake.

- **Bartleby stops at the top of the git repository.** Outside a repository, it looks only in the current directory. Otherwise, a stray `bartleby.toml` in your home directory would affect everything below it.
- **With no `bartleby.toml`, the current directory is the project.** Bartleby doesn't guess the top of the repository, because a repository can hold several projects.
- **`init` always uses the current directory, or the path you pass,** because that's where you want the project to start. It can be inside another one.
- **`--out` is relative to where you are.** In `site/`, `--out images` writes to `site/images`, and the `add` commands save that path. Any other path that Bartleby prints or saves is relative to the project's directory.

When the project is above the current directory, the first line of output names it. If any next steps have commands, the first step is to go there. The same step comes first when `init` adds to a project by its path:

```text
Using the project in /Users/ada/lantern, where bartleby.toml is.
```

```text
First, go to the project's directory:
  cd /Users/ada/lantern
```

Steps saved in `.bartleby/next-steps/` leave out the `cd` command.

## Questions

In a terminal, Bartleby asks for any value you didn't pass as a flag and haven't saved. It saves project settings, such as the name and accent, in `bartleby.toml`, so you aren't asked for them twice in the same project.

`init`, `add readme`, and `add site` offer what they find in the project's files: the README's title as the name, and the description and author in `package.json` or `pyproject.toml`. So does `add docs`, when it adds the project page. With no title or package name, they offer the directory's name.

When no file names the author, these commands offer the name in your git settings.

`init` groups its questions into steps, each with a heading such as "Step 2 of 4: The author". Only steps with a question left count, so flags and saved settings make the count smaller. If just one step is left, there's no heading. `src/question-steps.ts` lists the steps. When you add a question to `init`, add its flag there, and ask it in the same order.

The question about the accent shows each color next to its name, and the answer keeps its color. If the terminal can't show exact colors, or `NO_COLOR` is set, it shows only the names. A custom hex color has no preview.

The question about the repository offers the one in `package.json`, or else the one that the `origin` remote leads to, if it's on GitHub. You can accept the offer or edit it. Bartleby never uses it without asking.

Outside a terminal, or with `--no-input`, Bartleby never asks. A missing value is an error, unless it's one you can leave empty, such as `topics`. The error names everything that's missing, so you can pass it all on the next try.

After that, the error lists the answers that the questions would have offered, each ready to paste, with where it came from:

```text
Missing values for --name, --tagline, and --author: --no-input turns off questions.
Pass each one with a value, or leave out --no-input to be asked for them.

Bartleby suggests:
  --name Moth (from README.md)
  --tagline 'A moth tracker.' (from package.json)
  --author 'Ada Lovelace' (from package.json)
```

- **Bartleby never uses a suggestion on its own.** The command still stops, with the same exit code. Some suggestions are weak, such as the directory's name, so each one shows where it came from.
- **The error and the question can't differ,** because one function works out the answer for both. If a question offers nothing, the error suggests nothing. The question about the accent starts on the first one in every project, so that doesn't count as an offer.
- **One suggestion can build on another.** The GitHub Pages address comes from the repository, and the initial comes from the name. If you change the first, change the second too.
- **A file with a problem doesn't hide the error.** If a suggestion comes from a `package.json` that isn't valid, Bartleby leaves the suggestion out.
- **`release` suggests versions,** and `update` suggests lines for `bartleby.toml`, because it has no flags for settings.

A command checks the flags you pass before it asks anything, so a typo in one doesn't cost you the answers you've typed.

A dry run still asks its questions. It only skips the writing.

## Warnings

A warning never stops a command. What Bartleby does depends on whether it can ask:

- **In a terminal,** it asks before it writes something you'd probably want to change first: an accent that makes the icon's letter hard to read, a license with no license file, or unreleased changes in a project you're retiring. The default answer is No.
- **Outside a terminal, or with `--no-input`,** it warns you and writes the files, in every command. The warning shows how to fix the files after they're written, such as a command to run again with `--force`. In a dry run, it shows what to change before the real run.

A command that changes a saved setting warns you about [files that still have the old value](#files-with-the-old-value), even in a terminal.

`build site` never asks, so it always warns. `add icon` doesn't ask about an accent that's already saved in `bartleby.toml`, so it warns about that one too.

When `build site` finishes, it names each docs page it left out, with the links to that page.

### Warnings a project can ignore

Some warnings from `build site`, and every difference from `check`, end with a name, such as `[docs-not-listed]`. A project can list the names to ignore in `ignored_warnings`, for the whole project or for one file or directory. The [settings guide](../settings.md#ignore-a-warning) has the names.

- **A name means that you can ignore the message.** Give a message a name only if it describes something people do on purpose, such as leaving a page out of the docs. When in doubt, leave the name out: we can add one in any release, but can't remove one before 2.0.
- **A problem has no name,** because it can stop a release or the site. Neither does a warning about what a command is doing now, such as replacing a file that git can't restore, or about something left to do, such as an empty section.
- **Only `build site` and `check` use the list.** `add icon`, `add social-preview`, and `add site` still warn about an accent or tagline, with no name, because that's about the files they're writing.
- **Bartleby always prints how many warnings it ignored,** so nobody hides one and forgets it.
- **An item that Bartleby can't use is a warning, not an error.** It hides nothing, and it might be a name from a later Bartleby.
- **There's no flag.** No command needs the setting, and `check` never writes files, so it couldn't save one.

A broken link isn't a warning. `build site` lists every broken link in the project page and the docs, then stops before it writes anything.

## When a file already exists

| The file | What Bartleby does |
| --- | --- |
| Is the same | Leaves it alone, and reports it. `build site` [only counts it](#output) |
| Differs, in a terminal | Asks first, shows how many lines would change, and can list them |
| Differs, outside a terminal | Skips it, and suggests `--force` |
| Differs, with `--force` | Replaces it |

To see the changes outside a terminal, use `--dry-run` with `--force`. Under each file it would replace, Bartleby lists the lines that would change, as **Show the changes** does in a terminal. The `--dry-run` flag is what keeps the files safe: without it, `--force` replaces them. A binary file, such as a font, has no lines to show. `build site` never lists the lines, because nobody edits the pages it builds.

This is different for a file that uses a setting the command changes. [When a setting changes](#when-a-setting-changes) has the rule.

`add`, `init`, and `update` warn you when git couldn't restore a file they're about to replace, because it has uncommitted changes or isn't in a git repository. With `--force`, they warn you and replace it anyway. That warning doesn't suggest committing first, because by then it's too late.

Bartleby asks every question before it writes anything, so canceling leaves the project as it was. `bartleby.toml`, a line added to `.gitignore`, and the version files that `release` sets change without asking, because changing them is what you asked for. So do the steps in `.bartleby/next-steps/`, because the ones from an earlier run would be wrong.

`update` follows the same table, with a few limits:

- It never changes `README.md`, `CHANGELOG.md`, `SECURITY.md`, `site/index.md`, the docs, or `LICENSE`, even with `--force`.
- It doesn't add missing files, because you might have removed them on purpose. The exception is a font that `fonts.css` uses, because without it, the project's pages lose that font. If you keep your own `fonts.css`, `update` adds no fonts.
- It doesn't replace favicons or the social preview, because a project might have its own.
- In `publish.yml`, it keeps the versions of the actions, even with `--force`, because Dependabot moves them. `add github --force` replaces them with Bartleby's.
- In `pages.yml`, it changes only the version range, and doesn't ask first. `check` lists it if the rest differs, and `add site` compares it.

When `update` or `add styles` replaces a `fonts.css`, and fonts from an earlier Bartleby are still there, it prints the commands that delete them. It can't tell whether something else in the project uses them, so check before you run them. `check` lists them too, as `unused-fonts`.

`add site` and `init` don't bring back a `pages.yml` that someone deleted, because the site might be on another host. [Where the site is](#where-the-site-is) has the rule.

`add github` and `init` write `.github/SECURITY.md` only if the project has no security policy there, at the top level, or in `docs/`. GitHub shows the one in `.github/` first, so a new one could hide yours. Bartleby never replaces a policy, even with `--force`, and `check` doesn't compare it, because you write part of it.

Bartleby never deletes a file.

## When a setting changes

When `init` or an `add` command changes a saved setting, `bartleby.toml` and the command's files change together, or nothing does. For example, `add github --registries npm,pypi` changes `dependabot.yml` and `publish.yml` too. Otherwise, a script could save the new registries and skip `publish.yml`, and nobody would know that the project doesn't publish to PyPI.

What Bartleby does with a file that uses the setting depends on whether someone has edited it:

| The file | In a terminal | Outside a terminal | With `--force` |
| --- | --- | --- | --- |
| Is what Bartleby wrote for the old value | Asks first | Replaces it | Replaces it |
| Has edits | Asks first | Stops, and exits with 1 | Replaces it |
| Isn't needed with the new value, as `publish.yml` isn't with `--registries none` | Stops, and exits with 1 | Stops, and exits with 1 | Stops, and exits with 1 |

- **If you keep a file in a terminal,** the command stops there, prints that it wrote nothing, and exits with 0. You got what you asked for.
- **The error shows how to go on.** It lists every file to change by hand, and what `--force` would discard.
- **A file that doesn't use the setting** follows the rule for [a file that already exists](#when-a-file-already-exists). An edited issue template never stops a change to the registries.
- **An action's version and the copyright year don't count as edits.** Dependabot moves the first, and the second is when the project started. Without `--force`, Bartleby keeps both.
- **A setting saved for the first time isn't a change,** because no file has an older value. Neither is a value that's already in `bartleby.toml`. If you edit that file yourself, a command that you run later skips the files that differ, as usual.
- **A file from an earlier Bartleby can look edited,** if its template has changed since. Bartleby stops then too, rather than risk your edits.

A dry run prints the same thing as the real run, with the same exit code.

### Files with the old value

Other files can have the old value too, because a different command writes them. After the change, the command lists the ones that Bartleby knows about, with what to do about each:

```text
Warning: these files might still have the old name:
  README.md and site/index.md: change them by hand
  RELEASING.md: run bartleby update
```

That's the advice in a terminal. Outside one, `update` skips a file that differs unless it has `--force`, so the warning has the commands to see the changes and to make them:

```text
  RELEASING.md: run bartleby update --dry-run --force to see the changes, then run it without --dry-run to make them
```

The wording is "the changes" because `update --force` replaces every file that differs, not only the ones in the warning. The dry run shows them all.

`draft` and `retire` can change the name and repository, so they give this warning too.

The warning always lists a file that nobody edited. In one with edits, Bartleby looks for the old value, such as the name, or for the lines that would change, such as the ones about a registry. It can be wrong, so the warning uses "might". Bartleby leaves out a picture that it didn't draw, because it can't tell what the picture shows.

## When a write fails

A failed write never leaves a project in a state that's hard to understand:

- **Bartleby checks first.** If it doesn't have permission to write one of the files, it writes none of them.
- **A file is never half written.** Bartleby writes a copy next to the file, then puts the copy in the file's place. If that fails, it removes its copy.
- **The error shows how to start again.** If the disk fills up partway, the error names the files that changed. For most commands, running the same command again does the rest. `release` and `retire` can't run on a project they've already changed, so their error has you undo the changes first. A new project needs an empty directory, so the error from `init` has you delete the files.

In a project you already have, `init` and the `add` commands write `bartleby.toml` last. Until then, it has the old settings, so running the command again can tell what's left to do.

## Setting up a project

`init` starts a project, or adds Bartleby to an existing project. It decides by the directory, which is the path you pass, or the current directory:

- **An empty directory, or one that doesn't exist yet:** `init` starts a project there. A directory still counts as empty if it holds only `.git`, as in a clone of an empty repository, or `.DS_Store`.
- **The current directory, with files in it:** `init` adds to the project there.
- **A path to a directory with files in it:** `init` asks first, because you might have expected a new directory. Outside a terminal, it's an error.

Either way, `init` asks what to add, then asks only for what those choices need. It takes the same names in `--add`, as in `--add readme,changelog`. A flag that none of them uses is an error.

The docs never start ticked, because most projects don't need them on the first day. They do need a project page. If you pick the docs in a project with no page, `init` prints that it adds the page too, and asks what the page needs.

### A new project

- **What starts ticked:** everything but the docs. Outside a terminal, without `--add`, that's what the project gets.
- **The license:** `init` asks which one, and the question starts at none. Outside a terminal, without `--license`, the project has none.
- **The version:** a project with a changelog starts at 0.1.0-dev.0. A project without one has no releases, so `bartleby.toml` has no version, and the steps for the page are to publish it from main.

### A project you already have

- **What starts ticked:** anything but the docs with a missing file. The project page starts unticked if there's a `site/` directory or `.gitignore` ignores `site/`, because a tool such as MkDocs might build there. Something that's already there has the reason after its name. So do the docs, if their directory exists or the page they need starts unticked. Outside a terminal, a missing `--add` is an error.
- **What it offers as answers:** [what it finds in the project's files](#questions), and the keywords in `package.json` or `pyproject.toml`. It asks for the repository, then offers that repository's GitHub Pages address. It never changes the files it reads.
- **The license:** `init` never replaces a license file with a different license, even with `--force`. If there's no license file, but `package.json` or `pyproject.toml` names MIT or Apache-2.0, it offers to add one. For any other license, it asks whether to go on without a license file.
- **Versions:** it doesn't save a version for a project that has none, because that project might already have releases.

## Output

Bartleby reports one line for each file. A dry run lists what it would do:

```text
Would write styles/bartleby.css (new)
Would leave bartleby.toml as it is (no changes)
Would skip README.md (exists; use --force to replace it)
```

`build site` doesn't print a line for every file. It names the files it writes, and counts the unchanged ones in one line, because nobody edits them:

```text
Replaced _site/docs/install/index.html (adds 4 lines and removes 3 lines)
Left 20 files as they are (no changes)
```

One-line messages follow each other with no space between them. A blank line sets off anything else, such as a list of files, the lines that a file would change, or a summary at the end:

```text
Left 20 files as they are (no changes)

Warning: this file isn't part of this build, so it might be left from an earlier one. Bartleby never deletes a file, so if you don't need it, delete it yourself:
  _site/old.txt

Ignored 7 warnings: docs-not-listed
```

An error covers what happened, why, and what to do next:

```text
Could not use "green" as the accent: it isn't one of blue, coral, moss, teal, or plum, or a hex color.
Pass an accent name, or a hex color such as 8db872. In a shell, quote a color that starts with #, as in --accent '#8db872'.
```

Errors about the command line itself, such as a flag the command doesn't take, follow the same pattern.

### Next steps

After a command writes files, it prints what to do next, with a blank line before each step. Only one step starts with "Next". It's the first one, unless the step that [goes to the project's directory](#where-a-command-runs) comes before it, which starts with "First". The others start with when to do them, as in "After it's published, create the GitHub release".

A step's commands or link go right below its text. If the step has a second part, such as another way to do it, a blank line comes before that part.

`init`, `release`, and `retire` also save their steps in `.bartleby/next-steps/`, because they can't run again to print the same ones, and some steps wait for weeks:

- **`init`** uses `setup.md`. If there are only one or two steps, it saves nothing. Running `init` again replaces the file.
- **`release`** uses a file for the version, such as `0.2.0.md`. A dev version's steps aren't saved.
- **`retire`** uses `retire.md`.

The `add` commands have only a few steps, so they save nothing.

The steps go in the order to do them. For a new project, that's the first commit, GitHub, the docs, the page, and the first release. What has to wait until the repository is public comes last.

### Help

Help follows [clig.dev](https://clig.dev/). `bartleby --help` describes each command in one line, and the command's own help has more. Where examples help, a command's help ends with them, one per line with a `#` comment, as in the README's Usage section.

`bartleby help release` does the same as `bartleby release --help`, for people who try that first. `bartleby --help` doesn't list `help` as a command.

Asking for help with a command Bartleby doesn't have, such as `bartleby add logo --help`, is an error that lists the commands it does have.

## What `check` finds

`check` sorts what it finds into three groups:

- **Problems** need a fix, such as an old version range in `pages.yml`, a missing `site_url`, a broken link, a docs page with no title, versions that don't match, or no `package-lock.json` when `publish.yml` runs `npm ci`. `check` prints how to fix each one, and exits with 1 if it finds any.
- **Still to write** covers `README.md`, `site/index.md`, the docs, and `.github/SECURITY.md`. It lists the sections with nothing under their `##` heading but comments. It also lists a missing introduction, when the README, the project page, or the first page of the docs has only a comment where the introduction goes. It lists the security policy until you replace the question from Bartleby's template. A new project starts with a few of each. They never change the exit code.
- **Differences** are allowed, such as an edited `RELEASING.md`, a `pages.yml` from an earlier Bartleby, a README with no Usage section, or a link to a docs page that isn't on the site. If `pages.yml` runs a script of yours, such as `npm run site`, instead of a version of Bartleby, `check` lists it as not compared. A different version of an action, such as one that Dependabot moved, isn't a difference. Differences never change the exit code.

When a file isn't the same as Bartleby's version, `check` prints the command that compares them. It gives no advice for a file that the project ignores:

| The file | In a terminal | Outside a terminal |
| --- | --- | --- |
| `pages.yml` | `bartleby add site` | `bartleby add site --dry-run --force` |
| Any other | `bartleby update` | `bartleby update --dry-run --force` |

In a terminal, those commands ask first and offer to show the changes. Outside one, they'd skip the file without `--force`. That advice includes a reminder that `--dry-run` keeps the files as they are.

`check` lists every difference unless [the project ignores it](#warnings-a-project-can-ignore). It never reports that a project matches Bartleby if it ignored a difference.

A project can have a `bartleby.toml` and nothing else from Bartleby, such as one that only uses `bartleby draft`. That's not a problem, so `check` exits with 0. It reports that there was nothing to compare, not that the project matches Bartleby.

In a project with a page, `check` reads `site/index.md` and the docs with the same code as `build site`, but builds nothing. In the docs, it reads `index.md` and every page under Contents, so both commands find the same broken links and name the same empty sections. It doesn't list a page that's left out of the docs unless something links to it.

`build site` stops at the first of these problems in the docs, and `check` lists them all:

- `index.md` is missing.
- Contents has something other than `###` headings and links to pages.
- Two pages have the same address.
- A page has no title.

Until you fix the first three, `check` can't be sure which pages are on the site, so it doesn't list links to pages that aren't.

`check` also compares the values that `README.md`, `package.json`, `pyproject.toml`, and the license file share with `bartleby.toml`. It skips a value that only one side has, and leaves it to you to decide which side is right:

| The value | Compared with | If it doesn't match |
| --- | --- | --- |
| Version | Each other, and `version` | A problem, because `bartleby release` stops |
| Repository, in an npm package that `publish.yml` publishes | `repository` | A problem, because npm needs it to match the GitHub repository. A missing one is a problem too. |
| Description | `tagline` | A difference |
| The title of `README.md` | `name` | A difference |
| The paragraph right under the title in `README.md` | `tagline` | A difference |
| Author | `author` | A difference |
| License | The license file, or else `license` | A difference |
| License file | `license` | A difference |
| Keywords, in the form GitHub accepts | `topics` | A difference |

`check` skips a title that's only a logo, or that's written in HTML. The paragraph under the title counts only if it's 100 characters or fewer, the limit for a tagline. A longer one is an introduction of its own. `check` also skips a paragraph with an image or HTML in it, such as a row of badges. It doesn't look for the author, because a README doesn't have to name one.

For the rest of `README.md`, and for `site/index.md`, `check` compares only the `##` headings. It ignores extra sections, order, and capital letters. `src/headings.ts` lists the other names it recognizes for a section, such as Installation for Install.

## The GitHub repository

`init`, `add github`, and `add site` print the commands that put a project on GitHub. So does `add docs`, when it adds the project page. Bartleby never runs them.

- **No `origin` remote:** it prints `gh repo create` on every run until there's one, with `--private` because you can make a repository public later. It asks git, so it works offline. It doesn't ask GitHub, because GitHub gives the same answer for a missing repository as for a private one you can't see. In case the repository exists, it also prints how to connect the directory to it.
- **An `origin` remote:** in a new project, `init` prints `gh repo edit`. In any other project, a command prints it only when it changes one of the settings it uses. It's safe to run again. To change the topics, run `add github` with `--topics`, which also removes the ones you leave out. It finds those by comparing the new topics with the ones saved in `bartleby.toml`, not with GitHub. So if you delete a topic from the file by hand, or don't run the printed command, remove that topic on GitHub yourself.
- **What the commands set:** the description from `tagline`, the website from `site_url`, and the topics from `topics`. They leave out a setting that isn't saved. When `add readme` changes the tagline of a project with an `origin`, it prints how to set the description.
- **Topics:** `init` and `add github` ask for them once, and save an empty answer as `[]`. The question offers the keywords in `package.json` or `pyproject.toml`, in the form GitHub accepts: `Node.js` becomes `node-js`.
- **Private vulnerability reporting:** a command that writes `SECURITY.md` prints how to turn this on, because the file links to the repository's private report form. GitHub has the form only for public repositories. The step also links to [Make your project public](../going-public.md), because it's the only step that waits until then. `check` can't tell whether it's on, because Bartleby never asks GitHub.

An address on GitHub is an error if a name in it has a character that GitHub doesn't allow, such as a semicolon. The names go in commands that people paste, and a shell would read the rest as another command.

A project hosted anywhere else gets no gh commands, and no `SECURITY.md`.

## Where the site is

A project's code is on GitHub, but its site can be on GitHub Pages or another host. Bartleby has no setting for that. It goes by the site's address, and by whether the project has `pages.yml`:

- **An address on `github.io`** is always on GitHub Pages. `add site` and `init` write `pages.yml` if it's missing, and print the steps for the repository's settings.
- **Any other address** could be either, because a site on GitHub Pages can have its own domain. A command that writes `pages.yml` prints a step for each case: delete the workflow, or change the repository's settings. The step to delete it comes before the one that locks its actions.
- **If someone deleted `pages.yml`,** `add site` and `init` leave it out, and print the command that brings it back. They can tell because the project has `site/index.md` and a saved `site_url`, and the address isn't on `github.io`.
- **If the address changes** to one that isn't on `github.io`, and `pages.yml` is there, the command prints a step for each case again. If the lockfile lists the workflow, there's a step for that too.

An address with no path, such as `https://lantern.example.com`, needs its domain set in the repository's settings. One with a path, such as `https://example.com/lantern/`, uses the domain of the owner's user or organization site, so the steps leave that out.

`retire` prints the command that runs the Pages workflow, even if the workflow runs a script of the project's own. If there's no workflow, `retire` prints a step to publish the page on the site's host.

`release` prints nothing about the site. Pushing the tag publishes a site on GitHub Pages, and Bartleby can't tell whether another host builds the site itself.

## The lockfile for actions

GitHub's lockfile, `.github/workflows/actions.lock`, records the exact commit of each action that a workflow uses. Bartleby prints the commands that write it, and never runs them. `init`, `add github`, `add site`, `add docs`, and `update` read the lockfile to choose the step:

- **No lockfile:** a command that writes a new workflow prints how to lock the actions. Locking is optional, so a command that finds the workflow already there doesn't print the step again.
- **A lockfile that's missing an action the command wrote:** the command prints a step to update the lockfile, which must list every action in a locked workflow. For example, `add github --force` puts Bartleby's versions of the actions back in `publish.yml`.

## Versions

Projects move through three stages, and you type each version once. Bartleby writes it in the form each registry expects:

| Stage | npm | PyPI |
| --- | --- | --- |
| Development | `0.2.0-dev.0` | `0.2.0.dev0` |
| Release candidate | `0.2.0-rc.0` | `0.2.0rc0` |
| Release | `0.2.0` | `0.2.0` |

New projects start at `0.1.0-dev.0`. `bartleby.toml` has the project's registries. If it has none, Bartleby looks at the project's files:

- A `package.json` that isn't private means npm.
- A `pyproject.toml` with a `[project]` table means PyPI.
- With neither, the version lives in `bartleby.toml`.

Commands that write save what they find. In a terminal, `add changelog`, `add github`, `init`, and `update` ask you about it first.

Bartleby doesn't change a `pyproject.toml` that takes its version from somewhere else, with `dynamic = ["version"]`. If the settings for Hatch, PDM, or setuptools name a file, `release` prints which one to change. Otherwise, the version could come from a file or the git tag, so `release` prints what to do for each.

We announce only releases, so the draft templates for a release don't take a candidate or a dev version.
