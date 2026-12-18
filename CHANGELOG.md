# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Changed

- Settings go in `bartleby.toml` instead of `.bartleby.toml`, so the file is easy to see. In a project made with 0.1.0, rename yours with `git mv .bartleby.toml bartleby.toml`, or Bartleby asks for your settings again.
- Drafts and release notes go in `.bartleby/drafts/` instead of `dead-letter-office/`, and git ignores them without a line in your `.gitignore`. In a project made with 0.1.0, your next draft or release sets this up. After that, move your old drafts into `.bartleby/drafts/` and remove `dead-letter-office/` from `.gitignore`.
- A draft's file name keeps letters from scripts other than Latin, so a title such as "日本語のタイトル" gets a draft instead of an error. Latin letters still lose their accents. File names are cut at a word break after 60 characters, so a long title no longer makes a name the system can't save.
- `--prefer-not` is now `--dry-run`, the name people look for. `--prefer-not` is no longer accepted.
- The Pages workflow that `bartleby add site` and `bartleby new` write runs the newest Bartleby release in a range, such as `^0.2.0`, instead of one exact version. A project made with a dev build or a release candidate no longer pins a version that npm doesn't have.
- `bartleby add styles` also copies `fonts.css` and the web fonts it loads, into `fonts/` beside it. The package exports `fonts.css` and the fonts, as it does `bartleby.css`.
- A release candidate's release notes start by saying it's a candidate, and which release it comes before. The `RELEASING.md` that `bartleby add changelog` and `bartleby new` write says how to try a candidate from npm or PyPI, without touching the version you use.
- When a workflow in `.github/workflows/` publishes the release, `bartleby release` says that pushing the tag starts it, instead of listing a publish command to run. It still prints the commands that publish by hand.
- After a release, the first version `bartleby release` offers is the next minor version's dev version, such as 0.2.0-dev.0 after 0.1.0. From a dev version, it offers it after the release and the candidate. The `RELEASING.md` that `bartleby add changelog` writes now sets the next dev version after each release.
- `bartleby add icon` takes the initial as `--initial`, like `bartleby new` and `bartleby add site`. Run `bartleby add icon --initial B` instead of `bartleby add icon B`.

### Fixed

- Saving settings in `bartleby.toml` keeps your comments and layout.
- The `cd` step that `bartleby new` prints, and the paths in the commands `bartleby release` prints, are quoted so a shell reads them as written, even with `$` or a quote in the name.
- When version files disagree, the error says which version to set in each file, written the way that file writes versions. It no longer suggests deleting the version from `pyproject.toml`.
- Errors about a folder or file in the way no longer suggest `--out` on commands that don't have it.
- `--dry-run` in a terminal says it would ask before replacing a file, and how much would change, instead of saying it would skip the file.
- When a file can't be written, the output still lists the files written before it.
- A file Bartleby can't read is reported as a read problem, not a write problem.
- `bartleby build site` needs only the settings the page uses: the tagline, author, author website, initial, and accent. It no longer stops when `name` or `summary` is missing.
- `bartleby draft` with the `release` template stops before asking anything when there's no `CHANGELOG.md`.
- `bartleby release` stops on a registry it doesn't know in `bartleby.toml`, as `bartleby add github` does, instead of leaving it out silently.
- `bartleby release --help` says that only a release moves what's under Unreleased, and that a release or release candidate gets release notes.
- The questions for a website or repository say that an `http://` address works too.

## 0.1.0 - 2026-12-17

Bartleby sets up a small open-source project and drafts what you write around each release. It prints the git, GitHub, and publish commands instead of running them.

### Added

- `bartleby new` starts a project with a README, changelog, release checklist, GitHub templates, and a project page that GitHub Pages publishes when you push a version tag.
- `bartleby add` adds one of those parts to a project you already have, along with favicons and Bartleby's styles.
- `bartleby build site` turns the project page into HTML, with your favicons and the fonts served with the page.
- `bartleby release` sets the new version, moves what's under Unreleased in `CHANGELOG.md` under it, and writes release notes.
- `bartleby draft` writes a blog post, a Mastodon and Bluesky post, or a newsletter, and fills in what changed in a release.
- Bartleby saves your answers in `.bartleby.toml`, asks before it replaces a file, and shows what it would write with `--prefer-not`.
