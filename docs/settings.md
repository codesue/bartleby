# Settings in bartleby.toml

`bartleby.toml` holds a project's settings, such as its name, links, and colors. Bartleby asks for a setting the first time it needs one, and saves your answer there. You don't have to edit the file yourself, but you can.

You can run Bartleby in any subdirectory of a project in a git repository. It uses the nearest `bartleby.toml`, in the current directory or above it. If the file is above, Bartleby prints which project it's using. To start a separate project in a subdirectory, run `bartleby init` there.

Here's the file for a small npm package:

```toml
name = "Lantern"
tagline = "A quiet reader for your RSS feeds."
author = "Ada Lovelace"
author_website = "https://example.com"
repository = "https://github.com/you/lantern"
site_url = "https://you.github.io/lantern/"
initial = "L"
accent = "teal"
registries = ["npm"]
topics = ["cli", "rss"]
```

## Change a setting

Edit its line in `bartleby.toml`, or pass its flag to a command that uses it. Most flags have the same name as their setting. For example, `--accent` saves `accent`:

```sh
bartleby add icon --accent plum
```

For a hex color, leave out the `#`, because your shell might read it as the start of a comment:

```sh
bartleby add icon --accent e0b84c
```

To have Bartleby ask you again, delete the setting's line.

Bartleby keeps your comments, and any setting it doesn't know. The one exception is a comment inside a list, which Bartleby removes when it changes that list.

### If you use a flag

The command changes `bartleby.toml` and its files together. For `--accent`, that's the icons. If you've edited one of the files, what happens depends on where you run the command:

- **In a terminal,** Bartleby asks before it replaces a file. If you keep one that uses the setting, nothing changes.
- **In a script, or with `--no-input`,** Bartleby stops with an error, and nothing changes. The error names the files to change yourself. To replace them and lose your edits, add `--force`.

Files from other commands can have the old value too. Bartleby lists them, with what to do about each one:

```text
Warning: these files might still have the old name:
  README.md and site/index.md: change them by hand
  RELEASING.md: run bartleby update
```

In a script, or with `--no-input`, `bartleby update` doesn't replace a file that differs unless you add `--force`. To see the changes first, run the command in the warning.

To change the site's address, use `bartleby add site --site-url`. It also prints the steps to move the site.

To change the topics on GitHub, use `bartleby add github --topics` with the new list, then run the command it prints.

### If you edit bartleby.toml

The files you already have don't change. To update them:

- **README, changelog, and first docs page:** edit them yourself.
- **Project page:** the title and text are in `site/index.md`, so change them there. For anything else, such as the accent, build the page again.
- **`RELEASING.md` and the files in `.github/`:** run `bartleby update`. It leaves `SECURITY.md` alone, so if you change `repository`, change the link there yourself.
- **Icons:** run `bartleby add icon --force`.
- **Social preview:** if you added one with `bartleby add social-preview`, run that again with `--force`. `bartleby build site` draws its own each time.

## Look up a setting

To build a project page, you need `tagline`, `author`, `author_website`, `repository`, `site_url`, `initial`, and `accent`. You can leave out any other setting until a command asks for it.

### Project

These describe the project in its README, on its page, and on GitHub.

| Setting | What it's for | Value |
| --- | --- | --- |
| `name` | The project's name | Text |
| `tagline` | One line about what the project does | Text, up to 100 characters to fit the social preview |
| `repository` | Where the code is | A full address, such as `"https://github.com/you/lantern"` |
| `site_url` | Where the site is, with the project page and any docs | A full address, such as `"https://you.github.io/lantern/"` |
| `docs_directory` | Where the docs are, for [a docs site](docs-site.md) next to the project page | A directory in the project, such as `"docs"` |
| `footer_links` | [The links in the footer](#choose-the-footers-links) of the project page and the docs | A list of `"docs"`, `"code"`, `"changelog"`, and `"issues"`, or `[]` for none |
| `topics` | The repository's topics on GitHub | A list of up to 20, or `[]` for none. Use lowercase letters, numbers, and hyphens. |
| `license` | The license that Bartleby added | `"MIT"` or `"Apache-2.0"` |

### Author

These are about who made the project.

| Setting | What it's for | Value |
| --- | --- | --- |
| `author` | The name in the README, the license, and the page's footer | Text |
| `author_website` | The link in the page's footer | A full address, such as `"https://example.com"` |

### Icon and styles

These set how the project looks, and where its icons, styles, and social preview go. The `--out` flag sets each directory.

| Setting | What it's for | Value |
| --- | --- | --- |
| `initial` | The letter on the icon | One letter, such as `"L"` |
| `accent` | The color of the icon and the page | `"blue"`, `"coral"`, `"moss"`, `"teal"`, `"plum"`, or a hex color such as `"#8db872"` |
| `icons_directory` | Where `bartleby add icon` writes the icons | A directory in the project, such as `"public"` |
| `social_preview_directory` | Where `bartleby add social-preview` writes the picture | A directory in the project, such as `"public"` |
| `styles_directory` | Where `bartleby add styles` writes `bartleby.css`, the fonts, and `copy-buttons.js` | A directory in the project, such as `"public"` |

### Releases

These decide what `bartleby release` does, and what goes in your release notes.

| Setting | What it's for | Value |
| --- | --- | --- |
| `version` | The version, until `package.json` or `pyproject.toml` has one | A release such as `"0.1.0"`, a candidate such as `"0.1.0-rc.0"`, or a dev version such as `"0.1.0-dev.0"` |
| `registries` | Where you publish the project | A list of `"npm"` and `"pypi"`, or `[]` for none |
| `install_globally` | Whether release notes use `npm install -g`, for a package that people install for its command | `true` or `false` |

### Warnings

You can't set this one with a flag. Edit it in `bartleby.toml`.

| Setting | What it's for | Value |
| --- | --- | --- |
| `ignored_warnings` | The warnings that `build site` and `check` leave out | A list of names from [Ignore a warning](#ignore-a-warning), such as `["docs-not-listed:docs/dev/"]` |

### Retirement

`bartleby retire` saves these. Its `--date` flag sets `retired_on`. After that, `bartleby release` won't release the project.

| Setting | What it's for | Value |
| --- | --- | --- |
| `retired_on` | The day you stopped working on the project | A date, such as `"2026-12-26"` |
| `final_release` | The project's final release, if it had one | A version, such as `"0.4.1"` |
| `alternative` | A project to use instead | Text |
| `alternative_url` | Where that project is | A full address, such as `"https://example.com"` |

## Choose the footer's links

The footer of the project page and the docs can link to the docs, the code, the changelog, and issues. To choose the links, list them in `footer_links` in `bartleby.toml`, in the order you want. There's no flag for this setting:

```toml
footer_links = ["docs", "code", "changelog", "issues"]
```

Then build the site again.

Without this setting, the footer links only to the docs. People can't open the links to a private repository, so add `"code"`, `"changelog"`, and `"issues"` when [the repository is public](going-public.md#add-links-to-the-footer). If you don't take issues, leave out `"issues"`.

The footer leaves out a link with nowhere to go, such as `"docs"` in a project without a docs site, or `"changelog"` without a `CHANGELOG.md`. If the repository isn't on GitHub, the footer can link to the code, but not to the changelog or issues.

## Ignore a warning

Some warnings from `bartleby build site`, and every difference that `bartleby check` lists, end with a name. If you meant what the warning is about, you can ignore it:

```text
Left out docs/dev/testing.md (it isn't under Contents in docs/index.md) [docs-not-listed]
```

1. Add the name to `ignored_warnings` in `bartleby.toml`:

   ```toml
   # These guides are for contributors, so they stay off the site.
   ignored_warnings = ["docs-not-listed:docs/dev/"]
   ```

   Replace `docs/dev/` with the file or directory to ignore the warning for. To ignore it everywhere, leave out the colon and the path.

2. Run the command again. It prints how many warnings it ignored, so you don't forget them:

   ```text
   Ignored 7 warnings: docs-not-listed
   ```

To see the warnings again, delete the name from the list.

If a message has no name, you can't ignore it. That includes every problem that `check` finds, because a problem can stop a release or your site.

### Warnings about a file

You can ignore these everywhere, or for one file or directory:

| Name | What it's about | The file |
| --- | --- | --- |
| `docs-not-listed` | A page in the docs directory that isn't under Contents, or a link to one | The page that isn't listed |
| `file-diverged` | A file that isn't the same as Bartleby's version | That file |
| `missing-section` | A section from Bartleby's template that isn't there | `README.md` or `site/index.md` |
| `renamed-section` | A section with a different name in Bartleby's template | `README.md` or `site/index.md` |
| `unused-fonts` | Fonts from an earlier Bartleby that `fonts.css` no longer uses | The directory they're in, such as `styles/fonts` |
| `no-version-range` | A Pages workflow that stays on one version of Bartleby | `.github/workflows/pages.yml` |
| `not-compared` | A Pages workflow that `check` can't compare, such as one that runs your own script | `.github/workflows/pages.yml` |
| `name-mismatch` | A title that isn't the project's `name` | `README.md` |
| `tagline-mismatch` | A description, or a line under the title, that isn't the `tagline` | `package.json`, `pyproject.toml`, or `README.md` |
| `author-mismatch` | An author who isn't the `author` in `bartleby.toml` | `package.json` or `pyproject.toml` |
| `license-mismatch` | A license that doesn't match the license file or the `license` setting | `package.json`, `pyproject.toml`, or the license file |
| `topics-mismatch` | Keywords that don't match `topics` | `package.json` or `pyproject.toml` |

### Warnings about the icon and social preview

`build site` gives these, and they take no path. Other commands that use the accent or tagline, such as `add icon`, still warn you.

| Name | What it's about |
| --- | --- |
| `low-contrast` | An accent that makes the letter on the icon hard to read |
| `long-tagline` | A tagline that's too long for the social preview |
| `missing-characters` | Characters that the social preview leaves out, because its font doesn't have them |

## If another file has the same value

- **Version:** `bartleby release` changes the version in `package.json`, `pyproject.toml`, and `bartleby.toml` together. If they don't match, it stops and prints how to fix them.
- **License:** Bartleby uses the license file if there is one, or else the `license` setting. If they don't match, `bartleby check` lists the difference.
- **Tagline, author, and topics:** `bartleby check` lists any that don't match `package.json` or `pyproject.toml`. You can keep a difference you meant, and [ignore it](#ignore-a-warning).
- **Name and tagline in the README:** `bartleby check` compares the name with the title of `README.md`, and the tagline with the line under it. You can keep these differences too.

## Read the settings from a program

The file is [TOML](https://toml.io/), with every setting at the top level. Any setting can be missing, and the file can have names you don't know.

For the version, look in `package.json` first, then `pyproject.toml`, and then `bartleby.toml`.

From 1.0, each setting keeps its name and the values it accepts, and so does each name in `ignored_warnings`. The [stability policy](stability.md) has the details.
