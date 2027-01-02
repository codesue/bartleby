# Get started with Bartleby

Bartleby helps with the writing around your code: the README, the project page, the docs, the release notes, and the blog posts. It gives all your projects the same look and voice, from the first commit to the final release.

## Install Bartleby

Install Bartleby from npm. It needs Node 24 or later:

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

   Choose what to add, such as a README, a changelog, or a project page. Bartleby will ask you a few questions about the project, then write the files. It saves your answers in `bartleby.toml`, so you don't have to specify them again.

2. Put the project on GitHub. Bartleby prints the git and [gh CLI](https://cli.github.com/) commands to run. It also saves all the steps in `.bartleby/next-steps/setup.md`, so you can finish them later.

   You can use Bartleby without GitHub, but it assumes that's where you host your code.

3. Edit the project's files. Start with `README.md` and [`site/index.md`](project-page.md). Each file has comments that tell you what to write in each section.

4. Preview the project site:

   ```sh
   bartleby build site
   bartleby preview site
   ```

   Open the link that Bartleby prints. To stop the preview, press Ctrl+C.

5. Work on your project, and write its docs as you go. The docs are optional, but recommended.

   Docs are Markdown files in the `docs/` directory. Bartleby turns them into a site, with your project page as the home page. If you didn't choose them in `bartleby init`, add them now:

   ```sh
   bartleby add docs
   ```

   Start with `docs/index.md`, the page people see first when they open the docs. Use it to describe what your project does, how to install it, and how to try it. Put each of your other pages in its own file, such as `docs/commands.md`, and link to it from the Contents section in `docs/index.md`. For detailed instructions, see [Add a docs site](docs-site.md).

   To preview the docs, run:

   ```sh
   bartleby build site
   bartleby preview site
   ```

   This time, Bartleby prints a link to the docs, too.

6. Optional: When you're ready to share your project, follow these guides, from top to bottom:

   - Check your code and its git history for secrets, such as passwords, then [make your repository public](going-public.md).
   - [Set up GitHub Pages](github-pages.md) to publish your project page and docs.
   - [Write about your project](writing.md) to tell people what you've built. `bartleby draft` starts a post for you to finish.

## Add Bartleby to an existing project

1. Commit your work, so you can undo any changes that Bartleby makes.

2. In the project's directory, run:

   ```sh
   bartleby init
   ```

   Choose what to add, such as a README, a project page, or a docs site. Bartleby asks before it replaces a file.

3. Edit the files that Bartleby added. Each file has comments that tell you what to write in each section.

4. Do the steps that Bartleby prints. It also saves the steps in `.bartleby/next-steps/setup.md`, so you can finish them later.

## Find your next step

After the first commit, come back to Bartleby whenever you need to add, write, check, or release something:

| What to do | Command |
| --- | --- |
| Add something you left out, such as a changelog | `bartleby add` |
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

To see what you can add, run:

```sh
bartleby add --help
```

## Contents

### Build your site

- [Write your project page](project-page.md)
- [Set up GitHub Pages](github-pages.md)
- [Add a docs site](docs-site.md)

### Write and release

- [Make your repository public](going-public.md)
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
