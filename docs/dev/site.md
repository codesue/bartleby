# The project page

Every Bartleby project can have a one-page site. You write the page in Markdown, and `bartleby build site` turns it into HTML in Bartleby's look. This guide covers how that works, and how Bartleby's own page and its demo are built.

## What a project commits, and what's built

A project commits only what someone edits: `site/index.md`, anything else in `site/` such as images or a demo script, and the Pages workflow. Everything in `_site/` is built, by the workflow when it publishes, or by you to preview. Git ignores `_site/`.

GitHub's `.gitignore` for Python ignores `site/`, because MkDocs builds into it. `bartleby add site` warns when a project's `.gitignore` does, since git would leave the page out.

`bartleby build site` writes these into `_site/`:

- `index.html`, from `site/index.md`
- `bartleby.css`, `fonts.css`, and the fonts, from Bartleby's package
- the favicons, from the project's initial and accent
- `social-preview.png`, the picture a shared link to the page shows
- every other file in `site/`, as it is

It replaces files in `_site/` without asking, since nobody edits them. It never deletes one, so a file you remove from `site/` stays in your local `_site/` until you delete it.

## How the page is laid out

The page follows one simple shape:

- The `#` heading becomes the title, with the tagline from `bartleby.toml` under it.
- Each `##` heading starts a section, with its heading as a small label beside the text.
- An HTML block with the class `wide`, such as `<figure class="wide">`, spans the whole page. That's where demos go.
- The footer shows the project's name, its version, and the byline. The version links to its release in `repository`, from `bartleby.toml`. A dev version or release candidate has no GitHub release, so it isn't a link, and neither is the version of a project that isn't on GitHub.
- A retired project's page shows a notice under the tagline, in an `aside` with the class `retired`. `bartleby retire` writes it into `site/index.md`, right after the title.

HTML is allowed anywhere, so a page can hold a live demo. An HTML comment on its own, such as the guidance in a new page, is left out.

Every page is marked as English, with `lang="en"`. The templates and the byline are in English, and there's no setting to change it.

## Shared links

The page's address comes from `page_url` in `bartleby.toml`, such as `https://you.github.io/project/`. `bartleby new`, `add site`, and `init` ask for the project's repository first. When it's on GitHub, they offer its GitHub Pages address. Like every setting `build site` reads, a missing `page_url` is an error.

The address goes in the page's canonical link and its Open Graph tags, which point to `social-preview.png`. Social sites and chat apps need a full address for that picture, which is why the setting is required.

### The social preview

`src/social-preview.ts` draws a 1200 × 630 picture in the page's dark theme: the name in Charter, the tagline under it in muted ink, and the address in the accent's link color. A custom accent's address uses ink, as its links do on the page. The name shrinks to fit, and the tagline wraps to three lines at most.

All the text is in the bundled Charter, so the picture comes out the same on every computer. Charter covers Western European languages, such as English, Swedish, and Italian. A character it doesn't have, such as Polish ź, Greek, or an emoji, is left out, and `build site` warns which ones.

## Publishing

`bartleby add site` writes a Pages workflow, `pages.yml`, that runs when you push a version tag such as `v0.1.0`, or when you run it from the Actions tab. It installs the newest Bartleby release in the range the project was made with, builds the page, and publishes it with GitHub Pages. Before 1.0, that range doesn't include the next minor version. To move to it, run `bartleby update`. From 1.0, the range includes every later 1.x.

The workflow can't change two repository settings itself, so `add site` prints them as next steps: set the Pages source to GitHub Actions, and let version tags deploy to the github-pages environment. It also links to [Set up GitHub Pages with the gh CLI](../github-pages.md), which does the same from the command line. Keep that guide in step with the steps `add site` prints.

## Bartleby's own page

Bartleby's page is built from this repo with the code you're working on, not from npm. Its own `pages.yml` runs the same build as CI. Build it and check its HTML:

```sh
npm run site
```

Then open `_site/index.html` in a browser.

### The Try it demo

The demo on the page is a simulation in `site/demo.js`. It doesn't run Bartleby. Instead, it replays what the real commands print and write, recorded in `site/demo-data.js`.

`scripts/demo-data.ts` makes that recording. It runs `bartleby new` and `bartleby add icon` with sample values, then swaps the values for markers that the demo fills in with what someone types. Rerecord it after you change anything those commands print or write:

```sh
npm run demo
```

`test/demo-data.test.ts` fails until you do, so the demo can't fall behind.

Keep the demo simple. Add no new controls or question forms. Where it needs to show more, record real output.

## bartleby.css

`assets/bartleby.css` is the only place colors and type are defined. Every project copies it, so a change here reaches every project's page.

- `src/tokens.ts` reads the accent colors from it for the favicons.
- `test/tokens.test.ts` checks that each accent's text color, `--ink`, and `--ink-muted` pass WCAG AA contrast in both themes.
- Biome formats the CSS, with one property per line.

The roles behind the colors and type are in [Identity](../identity.md).
