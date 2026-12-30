# Get started with Bartleby

Bartleby makes your projects look and sound alike. It writes a README, a changelog, issue templates, and a project page for each one. When you release a new version, it helps with that too.

## Install Bartleby

You need Node 24 or later. Install Bartleby from npm:

```sh
npm install -g @codesue/bartleby
```

Until 1.0, a new version can change how Bartleby works. Read the [changelog](../CHANGELOG.md) before you update.

## Start a project

1. Make the project:

   ```sh
   bartleby new PATH
   ```

   Replace `PATH` with a name for the project's directory, such as `lantern`.

   Bartleby asks about the project, then writes the files. It saves your answers in `bartleby.toml`, so you don't have to type them again.

2. Put the project on GitHub. Bartleby prints the commands to run. They use git and the [gh CLI](https://cli.github.com/).

3. Edit the project's files. Start with `README.md`, `site/index.md`, and `docs/index.md`. For what to add, follow the comments in these files.

4. Preview the page:

   ```sh
   bartleby build site
   bartleby preview site
   ```

   Open the link that Bartleby prints. To stop the preview, press Ctrl+C.

When you're ready to publish the page, [set up GitHub Pages](github-pages.md).

## Add Bartleby to an existing project

1. Commit your work, so you can undo any change that Bartleby makes.

2. In the project's directory, run:

   ```sh
   bartleby init
   ```

   Choose what to add, such as a README, a project page, or a docs site. Bartleby asks before it replaces a file.

3. Edit the files that Bartleby added. For what to add, follow the comments in these files.

## Look after your project

Bartleby has a command for each stage of a project:

- **`bartleby add`** adds one thing at a time, such as an icon or a docs site.
- **`bartleby check`** finds problems to fix.
- **`bartleby draft`** starts a blog post, a microblog post, or a newsletter.
- **`bartleby release`** sets a new version, updates the changelog, and writes release notes.
- **`bartleby update`** updates the project to the version of Bartleby you have.
- **`bartleby retire`** adds a notice that you've stopped working on the project.

Bartleby never commits, pushes, or publishes anything. It prints the commands, and you run them.

To see every command, run:

```sh
bartleby --help
```

## Contents

### Guides

- [Set up GitHub Pages](github-pages.md)
- [Set up publishing to npm and PyPI](publishing.md)
- [Lock the actions in your workflows](locking-actions.md)
- [Add a docs site](docs-site.md)

### Reference

- [Settings in bartleby.toml](settings.md)
- [Styles in bartleby.css](styles.md)
- [Stability policy](stability.md)

### Design and writing

- [Identity](identity.md)
- [Voice guide](voice.md)
