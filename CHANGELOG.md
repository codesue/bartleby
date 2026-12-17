# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Changed

- Settings go in `bartleby.toml` instead of `.bartleby.toml`, so the file is easy to see. Where only `.bartleby.toml` exists, a command stops and says to rename it.
- Drafts and release notes go in `.bartleby/drafts/` instead of `dead-letter-office/`. Bartleby writes `.bartleby/.gitignore`, which has git ignore the whole folder, so it no longer adds a line to the project's `.gitignore` or suggests one for your global gitignore. A project made with 0.1.0 keeps its `dead-letter-office/` folder and `.gitignore` line until you remove them.
- A draft's file name keeps letters from scripts other than Latin, so a title such as "日本語のタイトル" gets a draft instead of an error. Latin letters still lose their accents. File names are cut at a word break after 60 characters, so a long title no longer makes a name the system can't save.
- `--prefer-not` is now `--dry-run`, the name people look for. `--prefer-not` is no longer accepted.
- The Pages workflow that `bartleby add site` and `bartleby new` write runs the newest Bartleby release in a range, such as `^0.2.0`, instead of one exact version. A project made with a dev build or a release candidate no longer pins a version that npm doesn't have.
- `bartleby add styles` also copies `fonts.css` and the web fonts it loads, into `fonts/` beside it. The package exports `fonts.css` and the fonts, as it does `bartleby.css`.
- A release candidate's release notes start by saying it's a candidate, and which release it comes before. The `RELEASING.md` that `bartleby add changelog` and `bartleby new` write says how to try a candidate from npm or PyPI, without touching the version you use.
- When a workflow in `.github/workflows/` publishes the release, `bartleby release` says that pushing the tag starts it, instead of listing a publish command to run. It still prints the commands that publish by hand. For a workflow that runs `npm stage publish`, those are the staging and approval commands.
- After a release, the first version `bartleby release` offers is the next minor version's dev version, such as 0.2.0-dev.0 after 0.1.0. From a dev version, it offers it after the release and the candidate. The `RELEASING.md` that `bartleby add changelog` writes now sets the next dev version after each release.
- `bartleby add icon` takes the initial as `--initial`, like `bartleby new` and `bartleby add site`. Run `bartleby add icon --initial B` instead of `bartleby add icon B`.

### Fixed

- Saving settings in `bartleby.toml` keeps your comments and layout. Only the lines for settings that change are rewritten, and a new setting goes after the last one. A value that spans lines still gets the whole file rewritten.
- The `cd` step that `bartleby new` prints, and the paths in the commands `bartleby release` prints, are quoted so a shell reads them as written, even with `$` or a quote in the name.
- When version files disagree, the error says which version to set in each file, written the way that file writes versions. It no longer suggests deleting the version from `pyproject.toml`.
- Errors about a folder or file in the way no longer suggest `--out` on commands that don't have it.
- `--dry-run` in a terminal says it would ask before replacing a file, and how much would change, instead of saying it would skip the file.
- When a write fails partway, the files written before it are already listed.
- A file Bartleby can't read is reported as a read problem, not a write problem.
- `bartleby build site` needs only the settings the page uses: the tagline, author, author website, initial, and accent. It no longer stops when `name` or `summary` is missing.
- `bartleby draft` with the `release` template stops before asking anything when there's no `CHANGELOG.md`.
- `bartleby release` stops on a registry it doesn't know in `bartleby.toml`, as `bartleby add github` does, instead of leaving it out silently.
- `bartleby release --help` says that only a release moves what's under Unreleased, and that a release or release candidate gets release notes.
- The questions for a website or repository say that an `http://` address works too.

## 0.1.0 - 2026-12-17

### Added

- `bartleby new` makes a new project folder with every part: README, changelog, project page, Pages workflow, `.github/`, `.gitignore`, and `.bartleby.toml`, starting at version 0.1.0-dev.0. It only writes into a folder that doesn't exist yet or is empty.
- `bartleby new --license MIT` or `--license Apache-2.0` adds a `LICENSE` file. The README then ends with a License section instead of the copyright notice, and the pull request template welcomes contributions.
- `bartleby new` leaves `dead-letter-office/` out of the project's `.gitignore` when your global gitignore already ignores it. Otherwise it prints the command that adds it there.
- `bartleby add styles` copies `bartleby.css` into a project, or into the folder named by `--out`.
- `bartleby add readme` writes `README.md` from a name, tagline, and summary, with Install, Usage, Contributing, and Copyright sections. In a terminal it asks for any value not passed as `--name`, `--tagline`, or `--summary`.
- `--author` on `bartleby add readme` and `bartleby new` sets the name in the copyright notice or license. It's saved in `.bartleby.toml` like the other answers, and asked for in a terminal when it's missing.
- `bartleby add icon` writes a project's favicons: its initial, as a capital, in Charter Regular on a rounded square of its accent color, as `favicon.svg`, a 32px `favicon.png`, and a 180px `apple-touch-icon.png`. The letter is drawn as a path, so the icon looks the same everywhere and needs no installed fonts. It writes to `public/` if the project has one, `icons/` otherwise, or the folder named by `--out`, and warns when the letter's contrast with a custom color is below 4.5:1.
- `bartleby add changelog` writes `CHANGELOG.md` in Keep a Changelog format, starting with an Unreleased section, and `RELEASING.md`, the checklist for a release. `bartleby new` writes both.
- `bartleby add github` writes `.github/`: a bug report and an idea issue template, a pull request template, and `dependabot.yml`. The Dependabot file lists GitHub Actions plus npm or pip, from the registries you pass to `--registries`, pick in a terminal, or Bartleby detects from `package.json` and `pyproject.toml`.
- `bartleby add site` writes `site/index.md`, the project page to edit, and `.github/workflows/pages.yml`, which publishes it with GitHub Pages when you push a version tag. It adds `_site/` to `.gitignore`, and says which two repo settings to change before the page is first published.
- `--author-website` on `bartleby add site` and `bartleby new` sets the address the page's byline links to. It's required, saved in `.bartleby.toml`, and asked for in a terminal.
- `bartleby build site` turns `site/index.md` into `_site/index.html`: the `#` heading and the tagline at the top, a section for each `##` heading, and a footer with the version and a byline. It writes `bartleby.css`, `fonts.css`, the fonts, and the favicons beside it, and copies any other file in `site/`. It never asks questions, so a missing setting is an error that names it.
- `bartleby draft post` writes a Markdown blog post as `dead-letter-office/<slug>.md`, or into the folder named by `--out`, with `draft: true` so it stays off your site until you change it. It takes a template, `note`, `build`, `essay`, or `release`, each with its own guidance in HTML comments. A `release` post is titled after the release, lists what changed, and goes in `dead-letter-office/<version>/`. In a terminal it asks for the title, a description, and tags. It warns when the description is over 160 characters, and adds `dead-letter-office/` to the project's `.gitignore` when git doesn't already ignore it.
- `bartleby draft microblog` writes a plain-text post for Mastodon and Bluesky, and `bartleby draft newsletter` a Markdown newsletter post, both in `dead-letter-office/`. Each takes a template: `note`, about the subject you pass to `--subject`, or `release`, which lists what changed in the release you pass to `--release-version` and links to its notes. A release's drafts go in `dead-letter-office/<version>/`, beside its notes. The microblog draft warns when it's over 300 characters.
- `--repository` on the `release` drafts sets the repository address that links to release notes start with. It's saved in `.bartleby.toml` with the project's name, and asked for in a terminal.
- `bartleby release` sets a new version in `package.json` and `package-lock.json`, `pyproject.toml` in PyPI's format, or `.bartleby.toml`. For a release, it moves what's under Unreleased in `CHANGELOG.md` under the new version and writes release notes, with install commands, to `dead-letter-office/`. A release candidate such as 0.1.0-rc.0 gets release notes and leaves Unreleased in place, and a dev version only changes the version. In a terminal it offers the likely next versions. It prints the git, GitHub, and publish commands to run, and never runs them. For a scoped npm package, the publish command has `--access public`, so it isn't published as private, unless `publishConfig` in `package.json` sets the access.
- `.bartleby.toml` holds a project's settings. Commands save the answers they're given there, so you aren't asked twice, and say which settings they saved.
- `--prefer-not` on every command that writes shows what it would write and writes nothing.
- `--force` replaces existing files without asking. Without it, Bartleby asks before replacing a file in a terminal, and skips the file outside one. The question says how many lines replacing the file would add and remove.
- `--no-input` on every command that writes turns its questions off, even in a terminal. A missing value is then an error that names its flag, and a file that would need asking about is skipped.
- `--help` shows examples for `bartleby` and for `new`, `add icon`, each `draft` format, and `release`, and `bartleby --help` ends with links to the repository and its issues.
- The design tokens and base styles in `bartleby.css`, exported as `@codesue/bartleby/bartleby.css`: light and dark themes that follow the system, five accents, type, spacing, tables, buttons, and text fields, and a page layout with a small label beside each section.
- Web fonts, served with the page instead of from a font service: Charter, Hanken Grotesk (roman and italic) and IBM Plex Mono (regular and medium), as WOFF2 with their licenses.
- The free Bitstream Charter font, bundled with its license so the icon can be drawn anywhere.
- Bartleby's own page, in `site/`, ported from the design export, with its Try it demo: a simulation of `bartleby new` and `bartleby add icon` for the name, tagline, and accent you choose. `npm run site` builds it with `bartleby build site`, and CI builds it on every push and checks it with html-validate.
- Bartleby's own favicon, a B on blue, in `icons/`.
- Bartleby's own issue and pull request templates, in `.github/`.
- Bartleby's own `RELEASING.md`.
