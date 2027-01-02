# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

Bartleby can now build a docs site, with search, next to your project page. `bartleby check` finds broken links, too. Some settings, flags, and classes have new names, so read Changed before you update.

### Added

- `bartleby build site` can build a docs site next to your project page, with a menu, search, and a list of the sections on each page. To start one in a new project, tick **Docs site** in `bartleby init`. To add one to a project you already have, run `bartleby update`, then `bartleby add docs`. [Add a docs site](https://codesue.github.io/bartleby/docs/docs-site/) has the steps.
- `bartleby preview site` serves the built site locally, at the same addresses as on GitHub Pages. To open it on another device on your network, such as a phone, pass `--host`.
- `bartleby build site` adds a page for addresses that don't exist, `404.html`. To use your own, put it in `site/404.html`.
- On project pages and docs pages, each block of code has a Copy button, and a wide table scrolls without moving the whole page. To get both on a page of your own, run `bartleby add styles`, then follow [the styles guide](https://codesue.github.io/bartleby/docs/styles/#wide-tables).
- The footer of the project page and the docs can link to the docs, the code, the changelog, and issues. To choose the links, set `footer_links` in `bartleby.toml`. Without it, the footer links only to the docs, because people can't open the links to a private repository. [Choose the footer's links](https://codesue.github.io/bartleby/docs/settings/#choose-the-footers-links) has the details.
- A new project page has a Docs section to turn on. You write the lists of guides and posts in Markdown, and Bartleby lines them up. For a page you already have, copy the section from a new project.
- `bartleby add social-preview` draws the picture that a shared link shows, for a site that Bartleby doesn't build. [Identity](https://codesue.github.io/bartleby/docs/identity/#the-social-preview) has the tags for your pages.
- A site can have [its own domain](https://codesue.github.io/bartleby/docs/github-pages/#optional-use-your-own-domain) or be on another host. If its address isn't on `github.io`, Bartleby prints what to do for each. The [steps for other hosts](https://github.com/codesue/bartleby/blob/main/docs/dev/other-hosts.md) are experimental. If you delete `pages.yml`, `bartleby add site` and `init` no longer write it again.
- `bartleby check` covers more. It lists broken links, problems that would stop your docs from being built, introductions you haven't written, docs sections with nothing in them, a security policy you haven't finished, and a README whose name or tagline doesn't match `bartleby.toml`.
- You can ignore a warning you don't need. Add its name, such as `docs-not-listed`, to `ignored_warnings` in `bartleby.toml`. [Ignore a warning](https://codesue.github.io/bartleby/docs/settings/#ignore-a-warning) lists the names.
- When you change a setting with a flag, Bartleby lists the other files that might still have the old value, and how to update each one.
- When Bartleby can't ask you for a value, such as in a script, the error suggests the answers it would have offered, ready to paste. It never uses one on its own.
- `bartleby init` and `add github` write a short security policy, `.github/SECURITY.md`, and print the command that turns on private reporting. If your project has a `SECURITY.md`, Bartleby leaves it alone.
- `bartleby init`, `add github`, and `add site` print the commands that lock the actions in your workflows, so a moved tag can't change what runs.
- Every `bartleby draft` command takes `--out`, to write the draft to a directory you pick. Before, only a post did.
- `bartleby.css` covers pages people use, not only pages they read. It styles disabled controls, toggle buttons, checkboxes, radio buttons, sliders, progress bars, and more kinds of fields. If you wrote rules for these, remove them. Two new classes, `light-only` and `dark-only`, show a different image in each theme.
- New guides cover each stage of a project: how to [write your project page](https://codesue.github.io/bartleby/docs/project-page/), [make your project public](https://codesue.github.io/bartleby/docs/going-public/), [write about your project](https://codesue.github.io/bartleby/docs/writing/), [release a new version](https://codesue.github.io/bartleby/docs/releasing/), [keep a project up to date](https://codesue.github.io/bartleby/docs/maintaining/), and [retire a project](https://codesue.github.io/bartleby/docs/retiring/).
- Two new guides cover every [setting](https://codesue.github.io/bartleby/docs/settings/) in `bartleby.toml`, and every class and custom property in [`bartleby.css`](https://codesue.github.io/bartleby/docs/styles/).

### Changed

- Some names are clearer. In a project you already have, change these, then run `bartleby update`:
  - The `page_url` setting is now `site_url`, and `--page-url` is now `--site-url`. In a project from before 0.3.0, the old name is `url`. Bartleby no longer renames settings for you.
  - The `wide` class is now `wide-figure`, and `--wide-width` is now `--wide-figure-width`. Change them in `site/` and in your own styles.
  - The `writing` class is now `link-list`, for any list of links. Change it in `site/` and in your own styles.
  - To set no topics, pass `--topics ""` in place of `--topics none`.
- `bartleby init` now starts new projects too. Run `bartleby init PATH` to start one in a new directory, or `bartleby init` in an empty one. In a directory with files, it adds Bartleby to the project there, as before.
- In a new project, you choose what to add and which license it has. Everything but the docs starts ticked. If you leave out the changelog, the project has no version, and the steps Bartleby prints publish its page from main. In a script, a new project gets everything but the docs, unless you pass `--add`.
- When a flag changes a saved setting, `bartleby init` and `bartleby add` change `bartleby.toml` and your files together. In a script, if you've edited a file that uses the setting, Bartleby writes nothing and exits with 1. Before, it saved the setting, skipped the file, and exited with 0. [If you use a flag](https://codesue.github.io/bartleby/docs/settings/#if-you-use-a-flag) covers how to keep your edits.
- With `--dry-run` and `--force` together, Bartleby shows which lines would change in each file, and still writes nothing. Outside a terminal, `bartleby check` suggests this to compare files.
- In a git repository, you can run Bartleby in any subdirectory of your project. It finds `bartleby.toml` in a directory above, and prints which project it's using. Before, a command such as `bartleby add icon` started a second project in the subdirectory. To start one there on purpose, run `bartleby init`.
- Release notes have `npm install`, not `npm install -g`. If people should install your package globally, pass `--install-globally` with your next release. Bartleby saves it, so you pass it once.
- In release notes, and in drafts of posts and newsletters about a release, a link from your changelog to a file, such as `docs/settings.md`, becomes the file's full address on GitHub. Before, it led nowhere. Bartleby warns you about links it can't change.
- On the project page, a Markdown link to a file works as it does on GitHub. If the file isn't on the site, the link goes to GitHub. If the file doesn't exist, `bartleby build site` stops, and lists every broken link at once.
- On the project page, an address that starts with `https://` or `http://` becomes a link, as it does on GitHub. Before, it was plain text.
- On the project page, each heading has the same address as on GitHub, and `###` headings have one too. Most don't change, but "What's new in 0.7?" goes from `#whats-new-in-0-7` to `#whats-new-in-07`. If you've shared a link to a section, check that it still works.
- `bartleby build site` puts its styles, fonts, scripts, and search index in `_site/_bartleby/`, and [they can change in any release](https://codesue.github.io/bartleby/docs/stability/#what-can-change-in-any-release). If a page of your own in `site/` uses one, run `bartleby add styles --out site/styles`, then link to that copy. To clear out the old files, delete `_site/`, then build again.
- `bartleby build site` also writes `_site/.nojekyll`, so a site that GitHub Pages publishes from a branch keeps its styles.
- Pages show their fonts sooner and download less, because the fonts are split into smaller files. `bartleby update` gets the new ones and prints the commands that delete the old ones. If you link to or import a font file yourself, change its name first. IBM Plex Mono no longer includes Cyrillic.
- The version in the footer no longer links to its release. Links in the footer are gray, not the accent color.
- In `bartleby.css`, the page's background color is on `html`, not `body`. If your styles set a background on `body`, move it to `html`.
- In `bartleby.css`, tabs in code are two characters wide, and a short page's footer sits at the bottom of the window. An audio player fills its container, and the text in a wide button is centered.
- Links to Bartleby's guides go to [its docs site](https://codesue.github.io/bartleby/docs/), which matches the latest release. `bartleby update` changes them in `RELEASING.md` and `publish.yml`. In `pages.yml`, change the link in the comment by hand, or keep yours.
- The workflow that publishes to PyPI names a release of PyPI's publish action, not a branch that moves. In a workflow you already have, replace `release/v1` with `v1.14.3`.
- A new `bartleby.toml` starts with a longer comment, with [the steps for changing a setting](https://codesue.github.io/bartleby/docs/settings/#change-a-setting). To add it to a file you already have, copy it from a new project.
- `bartleby add readme`, `add site`, and `add docs` offer answers from the files you have, as `bartleby init` does.
- Bartleby no longer asks for a summary. A new README, project page, and docs each have a comment where the introduction goes, with what to write, and `bartleby check` lists the ones you haven't written. In a project you already have, remove `summary` from `bartleby.toml`, because nothing uses it. In a script, remove `--summary`, which is now an error.
- When Bartleby asks for the author, it offers the name in your git settings, unless your project's files have one.
- `bartleby init` groups its questions into steps, so you can see how far along you are. Some questions have clearer wording, and the ones about GitHub and publishing come before the ones about your project page.
- `bartleby init` saves the steps it prints, in `.bartleby/next-steps/setup.md`, so you can finish later. The steps are in the order to do them. If there are only one or two, it doesn't save them.
- `bartleby release` and `bartleby retire` save their steps in `.bartleby/next-steps/`, not next to the drafts. Files from earlier releases stay where they are.
- When Bartleby asks for the accent color, it shows each color next to its name. In a terminal that can't show them, or with `NO_COLOR` set, you see only the names.
- When an error has you run the command again, it names the command, such as `bartleby build site`, so you know which one failed in a log or a script.
- Bartleby's output is easier to read. `bartleby build site` counts the files that didn't change in one line, and blank lines set off lists, changed lines, and next steps.
- Messages, help, and templates have clearer wording. In a project you already have, `bartleby check` lists files such as `RELEASING.md` and the bug report template as differences. To get the new wording, run `bartleby update`.

### Removed

- The `bartleby new` command.
- The `author_blog` setting and its flag, `--author-blog`. Every new project page has the Writing section, in a comment. Leave the flag out of your commands. You can delete `author_blog` from `bartleby.toml`.

### Fixed

- Bartleby stops if the repository's address on GitHub has a character that GitHub doesn't allow in a name. Before, an address such as `https://github.com/you/project;ls` would have run `ls` when you pasted the commands that Bartleby prints.
- When Bartleby can't write a file, such as on a full disk, it no longer leaves half of one. If it has to stop partway, the error names the files it changed and how to start again.
- If your project lets people choose a license, with files such as `LICENSE-MIT` and `LICENSE-APACHE`, the README links to them. Before, it reported that the project had no license.
- If `pyproject.toml` gets its version from a file, `bartleby release` names the file to change, or reminds you to change it. Before, it always reported that the version came from a git tag.
- `bartleby release` stops if Unreleased has only empty headings, such as `### Added`. Links such as `[#12]` work in release notes, because Bartleby copies their addresses too.
- A repository address that starts with `https://www.github.com` counts as one on GitHub.
- `bartleby build site` leaves out a directory that a link in `site/` leads to. Before, on newer versions of Node 26, it copied the directory's files into `_site/`. If your `site/` has a link like that, look for those files in `_site/` and delete them.
- `bartleby check` and `bartleby update` leave the versions of the actions in your workflows to you and Dependabot. Before, `update` could undo a change from Dependabot.
- `bartleby retire` always includes the step that publishes the notice on your project page.
- If your license file and the `license` setting don't match, Bartleby uses the file, and `bartleby check` lists the difference.
- In `bartleby.css`, `hidden` hides any element, and a section inside another element keeps the space above it. In Safari, a password field shows dots, and a menu is as tall as other fields.
- Titles are no longer too low in WebKit browsers on Linux, such as GNOME Web. `bartleby update` gets the corrected Charter font.

## 0.3.2 - 2026-12-25

### Changed

- For an npm project, `publish.yml` and `RELEASING.md` say to publish the first version by hand, then set up trusted publishing. In a project that already has these files, `bartleby check` lists them as differences. To get the new text, run `bartleby update`.
- A comment in the Pages workflow says to build a demo into a directory in `site/` that git ignores. That way, `bartleby build site` copies the demo and doesn't warn about it. In a project that already has the workflow, `bartleby check` lists it as a difference. Only comments changed, so you can keep yours.
- `bartleby check --help` and the README say to fix the problems and keep any difference you meant.
- `bartleby check` says when a project has no files to compare, such as one with only a `bartleby.toml`. Before, it said that the project matched Bartleby.
- The question and help for the tagline suggest 100 characters or fewer. `bartleby new`, `init`, `add site`, and `build site` warn you when a tagline is too long for the social preview.
- In a project with no license, a new README no longer says that the code is public, because the repository can be private. Bartleby doesn't change a README you already have, so edit its Copyright section yourself.

### Fixed

- For a project's first release, `bartleby release` says to publish to npm by hand. npm can't trust a workflow until the package exists, so the workflow can't stage that version. Before, the steps said to approve it anyway. `bartleby new`, `init`, and `add github` also say to publish the first version by hand.
- Changing a setting whose value spans lines, such as a long list of topics, keeps the other comments in `bartleby.toml`. Only comments inside the old value go. Before, every comment in the file did.
- A project page's social preview shortens a long tagline after a whole word. Before, it could stop in the middle of one.
- In `bartleby.css`, the caption of every figure is small, italic, and muted, with space above it. Before, only a wide figure's caption was.
- In `bartleby.css`, only lists in a page's text get space between their items. Before, every list without a class did, so the items in a menu didn't line up.
- In `bartleby.css`, `.retired` styles only the notice that `bartleby retire` writes, so you can use that class name for something else.

## 0.3.1 - 2026-12-25

### Added

- A project page can add to its `<head>`, such as a script or stylesheet for a demo. Put the HTML in `site/head.html`, and `bartleby build site` adds it after `bartleby.css`.
- `bartleby.css` has a name for the least height of buttons and fields, `--control-size`.

### Changed

- When Bartleby asks for the project's repository, it offers the one in `package.json`, or else the one that the `origin` remote leads to, if it's on GitHub.
- The Pages workflow that Bartleby writes says what to do when a demo has its own build step.
- `bartleby build site` lists any files in `_site/` that it didn't write, such as a copy of one you renamed or removed from `site/`. Bartleby never deletes a file, so you delete them yourself.

### Fixed

- For an npm project, `bartleby new` says to make a `package.json`, with the same version as `bartleby.toml`, and to commit it with `package-lock.json`. The workflow that publishes to npm needs both.
- A wide part of a project page, such as `<figure class="wide">`, runs to its closing tag, so its HTML can have blank lines. Before, it ended at the first one. Markdown between its tags now stays as you typed it.
- You can scroll a long line in a project page's code block with the keyboard in Safari.
- `bartleby check` says when it didn't compare your Pages workflow, because the workflow runs a script of yours instead of Bartleby. Before, it could say that the project matched Bartleby.
- `bartleby update` renames `url` to `page_url` in `bartleby.toml`, and keeps its value, its comment, and its place. Before, it asked for the address again and left `url` behind. `bartleby check` and `bartleby build site` say that `url` is now `page_url`.

## 0.3.0 - 2026-12-24

You can now add Bartleby to a project you already have, and check, update, or retire any project that uses it. `bartleby add github` also writes a workflow that publishes your releases to npm and PyPI.

### Added

- `bartleby init` adds Bartleby to a project you already have. You pick what to add: a README, a changelog, GitHub templates, or a project page. It offers answers from the files you have, and asks before replacing one.
- `bartleby check` lists what would stop a project from releasing or publishing its page, and says how to fix it. It also lists sections you haven't written yet, differences from Bartleby, and values that don't match between `package.json`, `pyproject.toml`, and `bartleby.toml`. It exits with 1 only when it finds a problem, so you can run it in CI.
- `bartleby update` updates a project to the version of Bartleby you're running, and asks for any new settings the page needs. It asks before replacing a file, and never changes `README.md`, `CHANGELOG.md`, `site/index.md`, or `LICENSE`.
- `bartleby retire` marks a project as retired. It adds a notice to `README.md` and the project page, and a Retired section to `CHANGELOG.md`. Then it prints the steps that publish the page, deprecate the package, and archive the repository. To announce it, run `bartleby draft post farewell`, or its microblog or newsletter version.
- `bartleby add github` writes `publish.yml`, a workflow that publishes to npm and PyPI when you push a version tag. It needs no stored token. npm releases are staged until you approve them, and PyPI releases wait for a reviewer in GitHub. A new guide covers the setup. `bartleby update` doesn't add new files, so to get the workflow in a project you already have, run `bartleby add github`.
- Bartleby warns when two workflows publish to the same registry, and `bartleby check` reports it as a problem.
- Bartleby prints the gh commands that put a project on GitHub. `bartleby new`, `init`, `add github`, and `add site` print how to create the repository, or how to set its description, website, and topics if it has an `origin` remote. The topics are a new setting, `topics`, which `--topics` or a question fills in, starting from your package's keywords.
- A guide to setting up GitHub Pages with the gh CLI. Bartleby links to it wherever it lists the Settings steps.
- `bartleby add site` warns when `.gitignore` ignores `site/`, as GitHub's `.gitignore` for Python does, because git would leave the page out.
- When Bartleby asks before replacing a file, you can look at the changes first. `bartleby add` also warns you if git couldn't restore the file.
- A new project page can end with a Writing section for your blog posts about the project. Bartleby asks for your blog when it makes the page, or takes `--author-blog`, and saves it as `author_blog`. The section stays commented out until you have a post to list. For a page you already have, copy the section from a new project.
- `bartleby release` and `bartleby retire` save the steps they print in `next-steps.md`, in `.bartleby/drafts/`, in case you want to finish later. In every command, a blank line now separates the steps.
- `bartleby help` shows the same help as `--help`. Add a command to see its own, as in `bartleby help release`.
- A stability policy says what stays the same from 1.0, and what can still change.

### Changed

- Bartleby now has the MIT License. You can use, change, and share the files it writes into your projects without including the license.
- The `url` setting is now `page_url`, and `--url` is now `--page-url`, because they mean the project page and not the author's website. In a project made with an earlier version, rename `url` to `page_url` in `bartleby.toml`.
- The version in a project page's footer links to its release on GitHub, so the page now needs `repository` in `bartleby.toml`. For a page you already have, `bartleby update` asks for it.
- `bartleby add styles` writes to `public/` if there is one, as `bartleby add icon` does. If not, it writes to `styles/`. To update styles you already have in the project's top-level directory, pass `--out .`.
- `bartleby.toml` records every project setting that a command uses, so you pass a flag such as `--out` only once. `bartleby add changelog` asks for the name and registries, or takes `--name` and `--registries`. `bartleby add github` asks for the repository, and outside a terminal it needs `--repository` or a saved one.
- Bartleby asks before it uses an accent that makes the icon's letter hard to read, and lets you pick another. Outside a terminal, it warns you and says how to change the accent.
- Bartleby checks the flags you pass before it asks anything. Before, a typo in `--accent` could cost you the answers you'd typed.
- Outside a terminal, the error for a missing value names every flag you still need to pass. Before, it named them one at a time.
- `bartleby build site` leaves out a section with nothing in it, such as Install in a new page, and warns you. Before, the page showed the heading by itself.
- `bartleby new` no longer takes `--force`. It did nothing, because `new` writes only into an empty directory.
- `bartleby new` works in a clone of an empty repository. Before, it refused any directory with a `.git` directory in it.
- `bartleby --help` describes each command in one line, and the command's own help says more. It now covers which version a new project starts at, and how Bartleby detects registries.
- Errors about the command line, such as an unknown flag or a value that needs quotes, say what to do next, like Bartleby's other errors.
- The guidance in the `note`, `build`, and `essay` drafts that `bartleby draft post` writes is plainer and suits more kinds of posts. A new `site/index.md` says how to make a demo span the whole page.
- In the Pages workflow that Bartleby writes, the job that builds the page no longer has permission to publish it. To get this in a project you already have, run `bartleby add site`, then replace `pages.yml` and keep your `site/index.md`. `bartleby check` tells you if your workflow isn't the same as Bartleby's.

### Fixed

- When you pipe Bartleby's output to a command that stops reading early, such as `head`, Bartleby still writes every file. Before, it crashed partway through.
- In a project that isn't on GitHub, a draft about a release points to `CHANGELOG.md` in the repository. Before, it linked to a release page that didn't exist.
- `bartleby add site` prints the steps for the repository's Pages settings only when it writes a new workflow, not each time you run it.
- `bartleby add readme` and `bartleby add github` no longer say a project has no license when it has a license file.
- `bartleby release` prints `gh release create` last, so the release notes don't go out before the version they say to install.
- The commands that `bartleby release` prints quote project and package names, so the shell reads them as written.
- The `RELEASING.md` that Bartleby writes and the steps that `bartleby release` prints say to check `CHANGELOG.md` when you bring a release into main, even without a conflict. Git can put main's newer entries under the release. They also say what to do about a conflict in a version file, which is common for a patch.
- Release notes and drafts keep everything in a changelog section. Before, a line that starts with `##` in a code block cut them short. Bartleby also reads headings with a v, such as `## v0.1.0`.
- `bartleby release` recognizes workflows that publish with uv, Poetry, Hatch, Flit, PDM, pnpm, Yarn, or Bun, and no longer tells you to publish by hand as well.
- `bartleby release` sets the version under `[ project ]` with spaces, and stops if it can't change the version in `pyproject.toml`. Before, it could leave the old version there or break the file.
- A project page's browser title, link previews, and footer show its title without Markdown, such as the backticks around a name.
- `bartleby build site` keeps HTML that has a comment on each side, and copies files that links in `site/` lead to.
- A `page_url` with a dot in the project's name, such as `https://you.github.io/sketch.js`, gets the right address for the social preview.
- Saving a setting keeps the comments in `bartleby.toml` when the last setting spans lines.
- When a patch has no release branch yet, `bartleby release` says which tag to start the branch from, or to find the commit if there's no tag. Before, it could name a tag that didn't exist.
- `--help` after a command Bartleby doesn't have, as in `bartleby add logo --help`, is an error that lists the commands it does have. Before, it showed the help for `bartleby add`.
- An empty `--out`, such as from an unset shell variable, is an error. Before, Bartleby wrote into the current directory.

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
