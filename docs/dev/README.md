# Working on Bartleby

These guides are for changing Bartleby itself. To use Bartleby, start with the [README](../../README.md).

Bartleby is one npm package that holds the CLI, the templates, and `bartleby.css`. They change together, so they share one version, one changelog, and one release.

## Set up

You need Node 24 or later. Install the dependencies:

```sh
npm ci
```

## Check your work

Before you call a change done, run the checks and the tests:

```sh
npm run check
npm test
```

`npm run check` runs TypeScript, Biome, and markdownlint. To fix the formatting, and the Markdown problems that markdownlint can fix, run:

```sh
npm run format
```

A few kinds of change need one more check:

- **What the package ships**, such as `package.json` or a file added to or removed from `templates/` or `assets/`. Pack Bartleby and install it into an empty directory:

  ```sh
  npm run test:packed
  ```

- **The project page**, in `site/`, `templates/site/`, `bartleby.css`, or `copy-buttons.js`. Build the page and the docs, and validate their HTML:

  ```sh
  npm run site
  ```

  To see the page, run `npm run preview`. To open it on your phone, see [Bartleby's website](website.md#build-and-preview).

- **A script on the project page or docs pages**, such as `assets/docs-search.js` or `site/demo.js`, or the HTML it uses. Run the browser tests:

  ```sh
  npm run test:browser
  ```

  The first time, [download the browsers](testing.md#run-the-browser-tests).

- **What `init` or `add icon` prints or writes.** Rerecord the demo on Bartleby's page:

  ```sh
  npm run demo:record
  ```

- **The actions in a workflow**, in `.github/workflows/`. Update the lockfile with GitHub's [gh-actions-lock](https://github.com/github/gh-actions-lock) extension:

  ```sh
  gh actions-lock
  ```

  Dependabot updates the lockfile itself when it moves an action.

## Try a change by hand

Build Bartleby, then run it in a scratch directory:

```sh
npm run build
node REPO/dist/bin.js init demo --dry-run
```

Replace `REPO` with the path to your Bartleby checkout. Don't install a development build globally over the Bartleby you use every day.

## Find your way around

Three directories affect every project. A change in one can reach every project that uses Bartleby:

- `src/` is the CLI. Each command has its own file in `src/commands/`, and every message people see is in `src/messages/`. To add a message, see [How Bartleby works](architecture.md#messages-and-errors).
- `templates/` holds the files Bartleby writes, as Nunjucks templates.
- `assets/` holds `bartleby.css`, the fonts, `copy-buttons.js`, and the styles and scripts for docs pages.

The rest are only for Bartleby:

- `site/` is Bartleby's project page, and `scripts/` records its demo.
- `docs/` holds Bartleby's docs, including these guides. `docs/index.md` is the first page of its docs site, and lists the pages for people who use Bartleby.
- `test/` holds the tests. `test/website/` checks Bartleby's website and README. The other tests check what affects every project, with snapshots of every template in `test/snapshots/`.

Don't rename or move a guide in `docs/` that people use. Bartleby's messages, the files it writes, and `bartleby.css` link to some of them on Bartleby's docs site, so the links in people's projects would break.

The npm package ships `dist/`, `assets/`, and `templates/`. It leaves out `docs/`, `site/`, and `test/`, so the steps that Bartleby prints link to the guides on the docs site. The site has the guides for the latest release. Main can have changes that nobody can use yet. The guides in `docs/dev/` aren't on the site, so link to those on GitHub.

## Ground rules

These are deliberate choices, not accidents of the code. Change one only on purpose.

- **Bartleby writes files and prints commands.** It never deletes a file of yours, commits, tags, pushes, publishes, or sends anything. It reads git to tailor what it prints, but never changes it.
- **It remembers only what you can see.** Settings live in the project's `bartleby.toml`. Bartleby writes nothing to the home directory, so people who share a computer don't share settings.
- **`bartleby.toml` records the configuration that was used.** When a command uses a project setting, it saves it, whether the value came from a flag, an answer, or the project's files. That way, nobody has to remember a flag. Choices for a single run, such as `--dry-run` or a post's title, aren't settings. When the project has its own record, such as the version in `package.json` or the license in `LICENSE`, that's the one that counts.
- **Drafts stay out of git without your help.** They go in `.bartleby/drafts/`, and `.bartleby/.gitignore` ignores that directory. Bartleby adds no line to a project's `.gitignore` for drafts and never edits the global gitignore.
- **Words are plain, and only questions have color.** The name carries the Melville joke, so flags, directories, messages, and errors stay plain. In a terminal, color marks the current question and any problem with an answer, and shows the accents. Nothing depends on color alone, and `NO_COLOR` turns it off.
- **Projects have no license by default.** Bartleby itself has the MIT License. We still don't take pull requests, and its pull request template has a note about that.
- **The byline goes in the site footer only,** not in READMEs, release notes, posts, or newsletters.
- **The main branch is always `main`.** Bartleby doesn't look for other names.
- **Names stay fixed after 1.0.** For what waits for 2.0, and what can change in any release, read the [stability policy](../stability.md). When in doubt, keep a name fixed: we can add a setting or flag later without 2.0.

## Write it down

- Templates and messages follow the [voice guide](../voice.md).
- Docs follow the [Google developer documentation style guide](https://developers.google.com/style). Use US English, the serial comma, and active voice, with "we" for project policy. Put anything to copy or run in a code block.
- Markdown keeps each paragraph on one line. Editors and GitHub wrap it.
- Each change people will notice gets one line under Unreleased in `CHANGELOG.md`. Fold small fixes and new flags into the feature they belong to.

## Guides

- [How Bartleby works](architecture.md): how a command turns into files. Read it before you add a command or a template.
- [Command rules](cli.md): how every command names things, asks questions, and handles existing files.
- [Testing](testing.md): what the tests cover, and how to write a new one.
- [The project page](site.md): how `bartleby build site` works for every project.
- [Publish the site on another host](other-hosts.md): experimental steps for Cloudflare, Netlify, and Vercel, and what we still need to try. Bartleby's messages link to it, so if you move it, leave a page at the old address that links to the new one.
- [Bartleby's website](website.md): how we build Bartleby's page, docs, and demo.
- [Identity](../identity.md): the look every Bartleby project shares.
- [Releasing](../../RELEASING.md): how we cut a release.
