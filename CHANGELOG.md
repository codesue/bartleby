# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `bartleby init` adds Bartleby to a project you already have. You pick what to add: a README, a changelog, GitHub templates, or a project page. It offers answers from your README, `package.json`, and `pyproject.toml`, and asks before replacing a file.
- `bartleby update` updates a project to the version of Bartleby you're running. It asks before replacing a file, sets the version range in the Pages workflow, and asks for any new settings the page needs. It never changes `README.md`, `CHANGELOG.md`, `site/index.md`, or `LICENSE`. When a page setting is missing, `bartleby build site` now tells you to run `bartleby update`.
- `bartleby check` reports what would stop a project from releasing or publishing its page, and says how to fix it. It also lists differences from Bartleby, such as a README with no Usage section. It exits with 1 only when it finds a problem, so you can run it in CI.
- A guide to setting up GitHub Pages with the gh CLI. `bartleby add site` and `bartleby new` link to it after the Settings steps, and so do the Pages workflow and `RELEASING.md` that Bartleby writes.
- `bartleby add github` writes `publish.yml`, a workflow that publishes to npm and PyPI when you push a version tag. It uses trusted publishing, so no token is stored. npm releases are staged until you approve them, and PyPI releases wait for a reviewer in GitHub. A new guide covers the setup. Bartleby warns when another workflow publishes to the same registry, and `bartleby check` reports it as a problem. `bartleby update` doesn't add new files, so to add the workflow to a project you already have, run `bartleby add github`.
- `bartleby retire` marks a project as retired. It adds a notice below the tagline in `README.md` and on the project page, and a Retired section to `CHANGELOG.md`. Then it prints the steps that publish the page, deprecate the package, and archive the repository, and never runs them. It saves the date, the final release, and any project you recommend instead in `bartleby.toml`. To announce it, `bartleby draft post farewell` and its microblog and newsletter versions write a draft. `bartleby.css` has a `retired` class for the notice.
- `bartleby add site` warns when `.gitignore` ignores `site/`, as GitHub's `.gitignore` for Python does, because git would leave the page out.
- When Bartleby asks before replacing a file, you can look at the changes first. `bartleby add` also warns you if git couldn't restore the file.
- With the new `author_blog` setting, a new `site/index.md` ends with a Writing section for blog posts about the project, commented out until you have a post to list. `bartleby new`, `init`, and `add site` ask for the blog, or take `--author-blog`. Without a blog, the page has no Writing section. `bartleby update` never changes `site/index.md`, so for a page you already have, copy the section from a new project. `bartleby.css` has a `writing` class for the list.
- A stability policy says what stays the same from 1.0, and what can still change.

### Changed

- `bartleby add styles` writes to `public/` if there is one, else `styles/`, like `bartleby add icon`. To update styles you already have in the project's top folder, pass `--out .`.
- `bartleby.toml` records every project setting that a command uses. `bartleby add styles` and `bartleby add icon` save the folder they write to as `styles_directory` and `icons_directory`, and use it again without `--out`. `bartleby add changelog` asks for the name and registries, or takes `--name` and `--registries`. `bartleby release` and `bartleby retire` save the registries they detect.
- In a terminal, Bartleby asks before it uses an accent that makes the icon's letter hard to read, and lets you pick another. Outside a terminal, every command that takes `--accent` warns you, and says how to change the accent afterward.
- `bartleby new` no longer takes `--force`. It did nothing, because `new` writes only into an empty folder.
- Errors about the command line, such as a flag the command doesn't take or a value with spaces and no quotes, say what to do next, like Bartleby's other errors.
- `bartleby --help` describes each command in one line, and the command's own help says more.
- Help says which version a new project starts at, and that `bartleby add github` detects the registries. A new `site/index.md` says how to make a demo span the whole page.
- The `url` setting is now `page_url`, and `--url` is now `--page-url`, so it's clear that it's the project page's address and not the author's website. In a project made with an earlier version, rename `url` to `page_url` in `bartleby.toml`.
- The version in a project page's footer links to its release on GitHub. The link uses `repository` in `bartleby.toml`, which the page now needs. `bartleby new` and `bartleby add site` ask for it, or take `--repository`. For a page you already have, `bartleby update` asks for it.
- The guidance in the `note`, `build`, and `essay` drafts that `bartleby draft post` writes is plainer and suits more kinds of posts.
- In the Pages workflow that Bartleby writes, only the job that publishes the page has permission to. `bartleby update` changes only the workflow's version range, so to get this in a project you already have, run `bartleby add site`, then replace `pages.yml` and keep your `site/index.md`.
- Bartleby now has the MIT License. You can use, change, and share the files it writes into your projects without including the license.

### Fixed

- When you pipe Bartleby's output to a command that stops reading early, such as `head`, Bartleby still writes every file. Before, it crashed partway through.
- In a project that isn't on GitHub, a draft about a release points to `CHANGELOG.md` in the repository. Before, it linked to a release page that didn't exist.
- `bartleby add site` prints the steps for the repo's Pages settings only when it writes a new workflow, not each time you run it.
- `bartleby add readme` and `bartleby add github` no longer say a project has no license when it has a license file.
- `bartleby release` prints `gh release create` last, after the release is published, so its notes don't go out before the version they say to install.
- The commands that `bartleby release` and `bartleby retire` print quote project and package names, so the shell reads them as written.
- The `RELEASING.md` that Bartleby writes says to check `CHANGELOG.md` when you bring a release into main, even without a conflict, because Git can put main's newer entries under the release.

## 0.2.0 - 2026-12-23

The settings file, drafts folder, and dry run have plainer names. `bartleby release` now prints the steps from the first release candidate to the next dev version, and shared project pages show a social preview.

### Added

- A shared link to a project page shows a social preview, a picture of the page's name, tagline, and address, and the page has a canonical link. Both come from the page's address, a new `url` setting that `bartleby add site` and `bartleby new` ask for. In a project made with 0.1.0, add a line such as `url = "https://you.github.io/project/"` to `bartleby.toml` before you build the page.

### Changed

- Settings go in `bartleby.toml` instead of `.bartleby.toml`, and drafts go in `.bartleby/drafts/` instead of `dead-letter-office/`, which git ignores without a line in your `.gitignore`. In a project made with 0.1.0, run `git mv .bartleby.toml bartleby.toml`, then change `@codesue/bartleby@0.1.0` to `@codesue/bartleby@^0.2.0` in `.github/workflows/pages.yml`, so the workflow builds the page with a version that reads the new file. After your next draft or release, move your old drafts into `.bartleby/drafts/` and remove `dead-letter-office/` from `.gitignore`. To get the new release steps, delete `RELEASING.md` and run `bartleby add changelog --no-input`, which keeps your `CHANGELOG.md`.
- `--prefer-not` is now `--dry-run`, and `bartleby add icon` takes the initial as `--initial`, like `bartleby new`.
- `bartleby release` supports release candidates and dev versions. A candidate's notes say which release it comes before, and after a release, the first version offered is the next dev version, such as 0.2.0-dev.0. The `RELEASING.md` that Bartleby writes covers both.
- `bartleby release` prints the steps for a release branch, one for each minor version, such as `release/0.1`. It reads the current branch from git: a minor version's first candidate or release starts the branch from main, a version on the wrong branch stops with how to get to the right one, and after a release, it prints how to bring the release's changelog section into main. To match, `bartleby new` prints `git init -b main`, so the project starts on main. After a release, it offers only the next dev version and a patch. The `RELEASING.md` that Bartleby writes follows the same steps, including patches.
- When a workflow publishes on a version tag, `bartleby release` says that pushing the tag starts it, instead of listing a publish command.
- `bartleby add styles` also copies the fonts that `bartleby.css` loads.
- Drafts about a release start with the sentence or two at the top of its changelog section, instead of copying every change. A microblog post now fits in 300 characters, and a post or newsletter links to the release notes for the full list. The `RELEASING.md` that Bartleby writes says how to write that summary and the entries under it.

### Fixed

- Draft file names keep letters from scripts other than Latin, and a long title no longer makes a name the system can't save.
- A project made with a dev build or a release candidate gets a Pages workflow that installs a Bartleby release npm has.
- Saving settings keeps the comments and layout of `bartleby.toml`.
- Commands that Bartleby prints quote paths, so the shell reads them as written.
- `bartleby release` stops on a registry it doesn't know in `bartleby.toml`, instead of leaving it out.
- `bartleby build site` needs only the settings the page uses, and `bartleby draft` with the `release` template checks for `CHANGELOG.md` before asking anything.
- Errors, help, and `--dry-run` output say more exactly what happens and what to do. For example, a version mismatch says which version to set in each file.

## 0.1.0 - 2026-12-17

Bartleby sets up a small open-source project and drafts what you write around each release. It prints the git, GitHub, and publish commands instead of running them.

### Added

- `bartleby new` starts a project with a README, changelog, release checklist, GitHub templates, and a project page that GitHub Pages publishes when you push a version tag.
- `bartleby add` adds any of those to a project you already have, along with favicons and Bartleby's styles.
- `bartleby build site` turns the project page into HTML, with your favicons and the fonts served with the page.
- `bartleby release` sets the new version, moves what's under Unreleased in `CHANGELOG.md` under it, and writes release notes.
- `bartleby draft` writes a blog post, a Mastodon and Bluesky post, or a newsletter, and fills in what changed in a release.
- Bartleby saves your answers in `.bartleby.toml`, asks before it replaces a file, and shows what it would write with `--prefer-not`.
