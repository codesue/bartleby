# Get started with Bartleby

Bartleby helps with the writing around your code: the README, the project page, the docs, the release notes, and the blog posts. It gives all your projects the same look and voice, from the first commit to the final release.

## Install Bartleby

You need Node 24 or later. Bartleby also assumes that your project's code is on GitHub, or will be. Install Bartleby from npm:

```sh
npm install -g @codesue/bartleby
```

Until 1.0, a new version can change how Bartleby works. Read the [changelog](../CHANGELOG.md) before you update.

## Start a project

1. Make the project:

   ```sh
   bartleby init PATH
   ```

   Replace `PATH` with a name for the project's directory, such as `lantern`.

   Choose what to add, such as a README, a changelog, or a project page. Then Bartleby asks about the project and writes the files. It saves your answers in `bartleby.toml`, so you don't have to type them again.

2. Put the project on GitHub. Bartleby prints the commands to run. They use git and the [gh CLI](https://cli.github.com/).

   Bartleby also saves all the steps in `.bartleby/next-steps/setup.md`, so you can finish them later.

3. Edit the project's files. Start with `README.md` and [`site/index.md`](project-page.md). For what to add, follow the comments in these files.

4. Preview the page:

   ```sh
   bartleby build site
   bartleby preview site
   ```

   Open the link that Bartleby prints. To stop the preview, press Ctrl+C.

To add something you left out, such as a [docs site](docs-site.md), run `bartleby add`. When you're ready to publish the page, [set up GitHub Pages](github-pages.md). Before you share the code, read [Make your project public](going-public.md).

## Add Bartleby to an existing project

1. Commit your work, so you can undo any change that Bartleby makes.

2. In the project's directory, run:

   ```sh
   bartleby init
   ```

   Choose what to add, such as a README, a project page, or a docs site. Bartleby asks before it replaces a file.

3. Edit the files that Bartleby added. For what to add, follow the comments in these files.

4. Do the steps that Bartleby prints. It also saves them in `.bartleby/next-steps/setup.md`, so you can finish them later.

## Find your next step

After the first commit, come back to Bartleby whenever the project needs something written, checked, or released:

| What to do | Command |
| --- | --- |
| [Write your project page](project-page.md) | `bartleby build site` |
| [Write about your project](writing.md) | `bartleby draft` |
| [Release a new version](releasing.md) | `bartleby release` |
| [Find what's broken or unfinished](maintaining.md#check-a-project) | `bartleby check` |
| [Update to a new version of Bartleby](maintaining.md#update-to-a-new-version-of-bartleby) | `bartleby update` |
| [Retire the project](retiring.md) | `bartleby retire` |

Bartleby writes files and prints commands. It never commits, pushes, publishes, or posts anything. You run the commands when you're ready.

To see every command, run:

```sh
bartleby --help
```

## Contents

### Build your site

- [Write your project page](project-page.md)
- [Set up GitHub Pages](github-pages.md)
- [Add a docs site](docs-site.md)

### Write and release

- [Make your project public](going-public.md)
- [Write about your project](writing.md)
- [Release a new version](releasing.md)
- [Set up publishing to npm and PyPI](publishing.md)
- [Lock the actions in your workflows](locking-actions.md)

### Maintain and retire

- [Keep a project up to date](maintaining.md)
- [Retire a project](retiring.md)

### Reference

- [Settings in bartleby.toml](settings.md)
- [Styles in bartleby.css](styles.md)
- [Stability policy](stability.md)

### Look and voice

- [Identity](identity.md)
- [Voice guide](voice.md)
