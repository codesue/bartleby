# Stability policy

From 1.0, you can move to any later 1.x, and your project keeps working. A change that would break it waits for 2.0.

Before 1.0, any minor version can change how Bartleby works. Check the [changelog](../CHANGELOG.md) for what changed.

## What stays the same in 1.x

- **Commands and flags.** Each one keeps its name, its defaults, and what it does. [Exit codes](#exit-codes) stay the same, and no command starts to need a new flag.
- **Settings.** Each setting in `bartleby.toml` keeps its name and the values it accepts. The [settings guide](settings.md) lists them.
- **Warning names.** Each name you can put in `ignored_warnings` keeps working and keeps its meaning. The settings guide lists them [under Ignore a warning](settings.md#ignore-a-warning).
- **Files.** The files Bartleby reads and writes keep their names and locations, except in [`_site/_bartleby/`](#what-can-change-in-any-release).
- **CSS names.** The classes, custom properties, and data attributes in `bartleby.css` keep their names. The [styles guide](styles.md) lists them.
- **Imports.** Paths such as `@codesue/bartleby/bartleby.css` keep working.
- **Publishing.** The workflow stays `publish.yml`, and its environments stay `npm` and `pypi`. npm and PyPI trust them by name.
- **Your page.** If it builds with 1.0, it builds with every later 1.x that supports your version of Node. It needs no new settings, and Bartleby adds no file that clashes with one in your `site/` directory.
- **Node.** Every 1.x runs on Node 24 until Node ends support for it in April 2028. After that, a later 1.x might require a newer version.

### Exit codes

| Code | What it means |
| --- | --- |
| `0` | The command finished. It might have warned you, or skipped a file. |
| `1` | The command stopped, or `bartleby check` found a problem. The error includes why, and what to do next. |
| `2` | The command line is wrong, such as an unknown flag, a missing value, or one that Bartleby can't use. |

## What can change in any release

- **Wording.** This covers messages, help, templates, and the commands Bartleby prints.
- **The look.** The colors, sizes, and spacing in `bartleby.css` can change.
- **What's in `_site/_bartleby/`.** `bartleby build site` keeps its styles, fonts, scripts, and search index there. We can add, rename, or remove any of them, so don't link to one from your own HTML. To use the styles on a page of your own, run `bartleby add styles`.
- **Additions.** We can add commands, flags, optional settings, templates, CSS names, and warning names.
- **What counts as an edit.** Bartleby can't tell a file from an earlier version from one you've edited. If a template changes, a command that changes a setting can stop at that file. For `RELEASING.md` and the files in `.github/`, run `bartleby update` first.
- **What `bartleby check` finds.** A later version can report a problem that an earlier one missed. If a later version treats something you ignore as a problem, `check` lists it with the other problems.

## What this means for you

- **In a script,** rely on [exit codes](#exit-codes), not on the text Bartleby prints. If you've edited a file, a command that writes it skips it and still exits with 0. To replace the file, add `--force`. A command that [changes a setting](settings.md#if-you-use-a-flag) stops instead, and exits with 1.
- **In CI,** `bartleby check` can start to fail after Bartleby updates. A new problem is always something that would stop a release or stop you from publishing your page.
- **On your page,** the look can shift a little when you publish. The Pages workflow installs the newest 1.x each time it runs.

### Keep your page on one version

In `.github/workflows/pages.yml`, replace the range, such as `^1.0.0`, with an exact version:

```yaml
- run: npx --yes @codesue/bartleby@VERSION build site
```

Replace `VERSION` with the version to stay on, such as `1.0.0`. `bartleby update` leaves an exact version alone, so change it yourself when you want a newer one.

## When we replace a name

The old name keeps working until 2.0. Check the changelog for what to use instead.
