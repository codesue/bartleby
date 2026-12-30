# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `bartleby release` takes `--install-globally`, for an npm package that people install for its command. The release notes then say `npm install -g`, and Bartleby saves `install_globally` in `bartleby.toml`, so you pass the flag once.
- `bartleby new`, `init`, `add github`, and `add site` print the commands that lock the actions in your workflows, so a moved tag can't change what runs. If your project already has a lockfile for its actions, Bartleby tells you when to update it.
- `bartleby build site` can build a docs site next to the project page. `bartleby add docs` writes a first page to start from, in `docs/index.md`, and turns the docs on. If the project has no project page, it adds that too. Once the docs have a second page, each page has a Search button, and nobody's searches go to another service. `bartleby new` adds the docs to every new project, and `bartleby init` lists them with what it can add, as in `--add site,docs`. [Add a docs site](docs/docs-site.md) has the steps. In a project you already have, run `bartleby update` first, so the Pages workflow uses a version that can build docs.
- `bartleby preview site` serves the site in `_site/` locally, and prints a link to it. Build it first with `bartleby build site`. The addresses match the ones on GitHub Pages, so you can check every link before you publish. To open the site on another device on your network, such as a phone, pass `--host`.
- `bartleby build site` adds a page for addresses that don't exist, `404.html`, with links to your project page and your docs. GitHub Pages and `bartleby preview site` both show it. To use your own page instead, put it in `site/404.html`.
- `bartleby build site` and `bartleby check` find broken links on the project page and in the docs, and list them all at once, each with its file and line. They also list links to docs pages that aren't under Contents in `docs/index.md`, because those links go to GitHub.
- `bartleby check` looks at your docs too, if you've set `docs_directory`. It lists the sections with nothing in them yet, and the problems that would stop the docs from being built, such as a missing `docs/index.md` or a page with no title.
- When you change a setting with a flag, Bartleby lists the other files that might still have the old value, such as your README or the social preview, and says how to update each one.
- Bartleby notices when your README doesn't match `bartleby.toml`. `bartleby check` compares the name with the README's title, and the tagline with the line under it, and lists any difference.
- A project's site can be somewhere other than GitHub Pages. If its address isn't on `github.io`, `bartleby new`, `init`, `add site`, and `add docs` also say what to do for another host: delete `.github/workflows/pages.yml`. After that, `add site` and `init` leave the workflow out, and print the command that brings it back. Before, they wrote it again. The [steps for other hosts](docs/dev/other-hosts.md) are experimental, because we haven't tried building a site from GitHub on them yet.
- For a site on GitHub Pages with its own domain, Bartleby says when to set the domain. [Set up GitHub Pages with the gh CLI](docs/github-pages.md#optional-use-your-own-domain) has the commands.
- You can ignore a warning you don't need. Some warnings from `bartleby build site`, and every difference that `bartleby check` lists, now end with a name, such as `[docs-not-listed]`. Add the name to `ignored_warnings` in `bartleby.toml`, for the whole project or for one file or directory, as in `docs-not-listed:docs/dev/`. Both commands say how many warnings they ignored, and you can't ignore a problem. [Ignore a warning](docs/settings.md#ignore-a-warning) lists the names.
- When Bartleby can't ask you for a value, in a script or with `--no-input`, the error suggests the answers it would have offered in a terminal. Each one is ready to paste and says where it came from, as in `--tagline 'A moth tracker.' (from package.json)`. `bartleby release` suggests the likely next versions, and `bartleby update` suggests lines for `bartleby.toml`. Bartleby never uses a suggestion on its own.
- `bartleby add social-preview` draws the picture that a shared link shows, for a site that Bartleby doesn't build, such as one made with Astro. [Identity](docs/identity.md#the-social-preview) has the tags that add it to your pages. A page made with `bartleby build site` already has one.
- `bartleby new`, `init`, and `add github` write a short security policy, `.github/SECURITY.md`. It asks people to report a security problem privately, and has a comment where you can say what counts as one. Bartleby also prints the command that turns on private reporting. If your project has a `SECURITY.md`, Bartleby leaves it alone. To add one to a project you already have, run `bartleby add github`.
- Every `bartleby draft` command takes `--out`, to write the draft to a directory you pick. Before, only a post did. There, a draft about a release has the project and version in its name, such as `lantern-0-2-0-microblog.txt`.
- A guide to the settings in `bartleby.toml`, in `docs/settings.md`, says what each one is for, which values it can have, and how to change it.
- `bartleby.css` covers pages people use, not only pages they read. Disabled buttons and fields fade. A toggle button with `aria-pressed="true"` gets a tint and a border. Number, password, phone, date, and time fields match text fields. Checkboxes, radio buttons, sliders, and progress bars use your accent. If your project already has the styles, run `bartleby update` to get these, then remove any rules you wrote for them.
- `bartleby.css` has two new classes, `light-only` and `dark-only`, to show a different image in each theme. Unlike a `<picture>`, they follow `data-theme`.
- A wide table on the project page scrolls on its own. Before, it made the whole page scroll sideways on a phone. `bartleby build site` puts each table you write in Markdown in a box with a new class from `bartleby.css`, `table-scroll`. For a table in your own HTML, [add the box yourself](docs/styles.md#wide-tables).
- Each block of code on a project page or docs page has a Copy button, a small icon that turns into a check after copying. The buttons come from a new script, `copy-buttons.js`. `bartleby add styles` writes it too, so you can load it on a page of your own. If your project already has the styles, run `bartleby add styles` again to get the script.
- A new project page has two more parts to turn on: a Docs section, which lists the guides people look up most, and a paragraph that links to the code, the changelog, and issues. Both are in comments, so they stay off the page until you want them. Write the guides as a Markdown list, such as `- [Settings](../docs/settings.md): Look up a setting.`, and `bartleby build site` lines up the descriptions next to the links. For a page you already have, copy the parts from a new project.
- A guide to the styles in `bartleby.css`, in `docs/styles.md`, lists every class and custom property, with examples. It also says how to put the sections of an app or a tool closer together.

### Changed

- When a flag changes a saved setting, `bartleby init` and `bartleby add` change `bartleby.toml` and your files together. In a script, if you've edited a file that uses the setting, Bartleby writes nothing, names the file, and exits with 1. Before, it saved the setting, skipped the file, and exited with 0. [If you use a flag](docs/settings.md#if-you-use-a-flag) says how to keep your edits.
- With `--dry-run` and `--force` together, Bartleby shows which lines would change in each file, and still writes nothing. Before, it said only how many. Outside a terminal, `bartleby check` now suggests `bartleby update --dry-run --force`, so a script or a coding agent can see how a file differs. Before, it suggested `bartleby update`, which skips the file there.
- A new `bartleby.toml` starts with a longer comment, to help people and coding agents change a setting in every file that repeats it. It links to [the steps](docs/settings.md#change-a-setting) and has the command that checks the project. Bartleby doesn't change the comments in a file you already have, so to add this one, copy it from a new project.
- Links to Bartleby's guides, in the steps it prints and the files it writes, go to [its docs site](https://codesue.github.io/bartleby/docs/), which matches the latest release. Before, they went to GitHub, where a guide can cover changes that aren't released yet. In a project you already have, `bartleby check` lists `RELEASING.md` and the workflows as differences. To get the new links in `RELEASING.md` and `publish.yml`, run `bartleby update`. In `pages.yml`, only a comment changed, so change its link by hand, or keep yours.
- To set no topics, pass `--topics ""`, as you do with `--tags ""` for a post with no tags. Before, you passed `--topics none`, and an empty value was an error. Now `none` is a topic like any other.
- `bartleby add readme`, `add site`, and `add docs` offer answers from the files you have, as `bartleby init` does: the README's title, and the description and author in `package.json` or `pyproject.toml`. Before, they offered only the directory's name.
- The `page_url` setting is now `site_url`, and `--page-url` is now `--site-url`, because the address covers the project page, the docs, and the 404 page. In a project you already have, rename `page_url` to `site_url` in `bartleby.toml`, then run `bartleby update`. If the project is from before 0.3.0, the old name is `url`. Bartleby no longer renames settings for you. If you pass `--page-url` in a script, change it to `--site-url`.
- On the project page, a link in Markdown leads to a file in the project, as it does on GitHub. A link to a file that isn't on the site goes to GitHub, and `bartleby build site` stops if a link goes to a file that doesn't exist. Before, it kept every link as you wrote it, so a link such as `../CHANGELOG.md` was broken on the page.
- `bartleby build site` counts the files that didn't change in one line, such as `Left 20 files as they are (no changes)`, so the pages that changed and any warnings are easier to see. Before, it printed a line for each one.
- Release notes say `npm install`, not `npm install -g`, unless you've passed `--install-globally` or set `install_globally = true`. Before, any package with a command got `-g`, even one that goes in a project. If people should install yours globally, pass the flag with your next release.
- The workflow that publishes to PyPI uses version 7 of `setup-python`, and names a release of PyPI's publish action, `v1.14.3`. Before, it named a branch that moves with every release. Bartleby doesn't change the versions in a workflow you already have, so replace `release/v1` with `v1.14.3` in yours. From then on, Dependabot suggests new releases.
- The next steps that Bartleby prints have more space, so an alternative, such as publishing by hand, stands apart from the commands above it. More of the commands are on lines of their own, ready to copy.
- In a project page's Writing section, you can list your posts in Markdown, as in `- [POST_TITLE](POST_URL)`.
- The `writing` class, for a list of posts, is now `link-list`. It's for any list of links, with or without descriptions. If your page's Writing section has a list in HTML, write it in Markdown, or change its class to `link-list`. If you use `writing` in your own styles, change it there too. If you miss one, the list still works, but it has bullets.
- The `wide` class, for a figure or demo that's wider than the text, is now `wide-figure`, and `--wide-width` is now `--wide-figure-width`, so the names say what they're for. In a project you already have, rename both in `site/` and in your own styles. If you miss one, the page still builds, but the figure is only as wide as the text.
- In `bartleby.css`, an audio player fills its container, and the text in a wide button is centered.
- In `bartleby.css`, a tab in a block of code is two characters wide, not eight, so more of each line fits on a phone. Copied code keeps its tabs.
- In `bartleby.css`, a short page's footer sits at the bottom of the window. Before, it could end partway up, with blank space under it. This covers a `site-footer` directly in a `page`.
- In `bartleby.css`, the page's background color is on `html`, not `body`, so a page can dim all of the window behind a dialog in Safari. If your styles set a background on `body`, move it to `html`.
- Pages show their fonts sooner and download less. Hanken Grotesk and IBM Plex Mono are split into smaller files, and a page gets only the ones it needs. The pages that `bartleby build site` makes also load the body font first. On Android, pages move less when the heading font arrives. If your project has the styles, run `bartleby update` to get the new `fonts.css` and the fonts it uses. It prints the commands that delete the old ones, `HankenGrotesk.woff2`, `HankenGrotesk-Italic.woff2`, `IBMPlexMono-Regular.woff2`, and `IBMPlexMono-Medium.woff2`. Before you delete them, check whether a page of your own links to one. If you import one from `@codesue/bartleby/fonts/`, change its name too. IBM Plex Mono no longer includes Cyrillic, so that text in code uses the reader's own font.

- `bartleby build site` puts its styles, fonts, scripts, and search index in a directory of their own, `_site/_bartleby/`. Before, they shared `_site/` with your files. What's in the directory [can change in any release](docs/stability.md#what-can-change-in-any-release), and you can't put files of your own there. If a page of your own in `site/` uses one of the files, such as `bartleby.css`, run `bartleby add styles --out site/styles`, then link to that copy. The first time you build on your computer, Bartleby warns about the old files. To clear them out, delete `_site/`, then build again.
- `bartleby build site` also writes an empty file, `_site/.nojekyll`. Without it, a site that GitHub Pages publishes from a branch has no styles.

### Removed

- The `author_blog` setting and its flag, `--author-blog`. Every new project page now has the Writing section, in a comment, and it no longer names your blog. Leave the flag out of your commands. If `author_blog` is in your `bartleby.toml`, you can delete it. Bartleby ignores it.

### Fixed

- Bartleby stops if the repository's address on GitHub has a character that GitHub doesn't allow in a name. Before, it put the name in the commands it prints, so an address such as `https://github.com/you/project;ls` would have run `ls` when you pasted them.
- When Bartleby can't write a file, such as on a full disk, it no longer leaves half of one. It checks that it can write every file before it starts. If it still has to stop partway, the error names the files it changed and says how to start again.
- `bartleby build site` leaves out a directory that a link in `site/` leads to, whichever version of Node you use. Before, on newer versions of Node 26, such as 26.15.1, it said that it left the link out, but copied the directory's files into `_site/` anyway. If your `site/` has a link like that, look for those files in `_site/` and delete them.
- `bartleby check` and `bartleby update` leave the versions of the actions in your workflows to you and Dependabot. Before, `check` listed a version that Dependabot had moved as a difference, and `update` could move it back.
- `bartleby retire` says how to publish the notice on your project page, on GitHub Pages or another host. Before, it left that step out if the project had no Pages workflow, or had one that runs your own script.
- If your license file and the `license` setting don't match, Bartleby uses the file, and `bartleby check` lists the difference. Before, Bartleby used the setting, so a new README could name a license you'd replaced.
- In `bartleby.css`, `hidden` hides any element. Before, buttons, labels, tags, sections, the list of posts, and the footer stayed on the page.
- In `bartleby.css`, a section keeps the space above it when it's inside another element, such as one that a script fills in.
- In `bartleby.css`, a password field shows dots in Safari. Before, it showed empty boxes.
- In `bartleby.css`, a menu is as tall as other fields in Safari. Before, it was shorter.
- Titles and other headings sit where they should in WebKit browsers on Linux, such as GNOME Web. Before, they were too low, because the bundled Charter font had a wrong measurement. If your project already has the fonts, run `bartleby update` to get the new one.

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
