# The project page

Every Bartleby project can have a one-page site, with docs next to it. You write them in Markdown, and `bartleby build site` turns them into HTML in Bartleby's look. This guide covers how that works, and how Bartleby's own page and its demo are built.

## What a project commits, and what's built

A project commits only what someone edits: `site/index.md`, anything else in `site/` such as `head.html`, images, or a demo script, and the Pages workflow. Everything in `_site/` is built, by the workflow when it publishes, or by you to preview. Git ignores `_site/`.

GitHub's `.gitignore` for Python ignores `site/`, because MkDocs builds into it. `bartleby add site` warns when a project's `.gitignore` does, since git would leave the page out.

`bartleby build site` writes these into `_site/`:

- `index.html`, from `site/index.md`, and `site/head.html` if there is one
- `404.html`, the page people see at an address that doesn't exist, unless the project has its own in `site/`
- `bartleby.css`, `fonts.css`, the fonts, and `copy-buttons.js`, from Bartleby's package
- the favicons, from the project's initial and accent
- `social-preview.png`, the picture a shared link to the page shows
- `docs/`, if `bartleby.toml` has a `docs_directory`
- every other file in `site/`, as it is

It replaces files in `_site/` without asking, since nobody edits them. It never deletes one, so a file you remove from `site/` stays in your local `_site/` until you delete it. `build site` warns which files in `_site/` it didn't write. The published page doesn't have them, because the workflow builds into an empty `_site/`.

## How the page is laid out

The page follows one simple shape:

- The `#` heading becomes the title, with the tagline from `bartleby.toml` under it.
- Each `##` heading starts a section, with its heading as a small label beside the text.
- An HTML block with the class `wide`, such as `<figure class="wide">`, spans the whole page. That's where demos go. It runs to its closing tag, past any blank lines. Everything in it is HTML, so Bartleby leaves Markdown in it as you typed it.
- The footer shows the project's name, its version, and the byline. The version links to its release in `repository`, from `bartleby.toml`. A dev version or release candidate has no GitHub release, so it isn't a link, and neither is the version of a project that isn't on GitHub.
- A retired project's page shows a notice under the tagline, in an `aside` with the class `retired`. `bartleby retire` writes it into `site/index.md`, right after the title.
- A new page ends with three parts in comments, which stay off the page until someone removes the comment marks:
  - A Docs section, for the guides people look up most. It's a Markdown list, and each item is a link, a colon, and a description. `build site` takes out the colon and lines up the descriptions next to the links, with the class `link-list`.
  - A paragraph that links to the code, the changelog, and issues. Not every project has a public repository or takes issues. It has no heading, because two sentences look too small as a section, so it ends the section above it. If the repository isn't on GitHub, the page doesn't have it.
  - A Writing section, for blog posts about the project. It's a Markdown list too, and each item is only a link. `build site` removes the bullets, with the class `writing`.

The Docs and Writing lists get their layout only in sections with those names. If an item has another form, such as a sentence with no link, the whole list stays an ordinary one. `src/site.ts` has the rules.

A code block takes keyboard focus, so people can scroll a long line without a mouse. Bartleby changes only code blocks written in Markdown. In your own HTML, add `tabindex="0"` to a `<pre>` that can scroll. Biome warns against that attribute, so `biome.json` turns the rule off for the HTML that needs it.

`copy-buttons.js` puts each block of code in a box with a Copy button, on the page and in the docs. It leaves out code in a wide part or in a custom element, such as a live demo's. The [styles guide](../styles.md#copy-buttons) has the rules.

HTML is allowed anywhere, so a page can hold a live demo. An HTML comment on its own, such as the guidance in a new page, is left out. So is a section with nothing in it but comments, and `build site` warns which ones.

Every page is marked as English, with `lang="en"`. The templates and the byline are in English, and there's no setting to change it.

A link or image in the Markdown leads to a file in the project, so it works on GitHub too. On the site, it goes to that file's page or copy, or else to the file on GitHub. `build site` stops at a link to a file that doesn't exist. `src/commands/build/links.ts` has these rules, and the docs follow them too. HTML in a page stays as it is, so its addresses are the ones on the site.

### Add to the page's head

For a script, a stylesheet, or a tag that belongs in `<head>`, put its HTML in `site/head.html`:

```html
<link rel="stylesheet" href="demo.css">
<script src="demo.js" defer></script>
```

`build site` puts it at the end of `<head>`, after `bartleby.css`, so its styles can override Bartleby's. It uses the file as it is, and doesn't copy it into `_site/`. The docs pages don't use it.

## The 404 page

GitHub Pages shows `404.html` for any address on the site with nothing at it, such as `/project/docs/instal/`. The page links to the project page, and to the docs if the project has them. `templates/site/404.html.njk` holds the whole page, with its drawing and the styles for it.

The browser keeps the missing address, so a relative link would start from there and break. Instead, every link to the site starts with the path in `page_url`, such as `/project/`, or `/` for a site at the root. The template calls that path `base`.

To use its own page, a project adds `site/404.html`. `build site` copies that file as it is and doesn't write one. Its links to the site need to start with the same path.

## Docs

With `docs_directory = "docs"` in `bartleby.toml`, `build site` also turns `docs/index.md`, and each page in its Contents section, into HTML in `_site/docs/`. [Add a docs site](../docs-site.md) says how to write one. A project has to ask for this, because plenty of projects have a `docs/index.md` that another tool builds, such as MkDocs.

Three files make up the design:

- `templates/site/docs.html.njk` lays out every page.
- `assets/docs.css` holds only the layout. Its colors, fonts, sizes, and Copy buttons come from `bartleby.css`.
- `assets/docs.js` starts a long list of contents at the page you're on. Without JavaScript, the list starts at the top, and everything else works.

The Contents section becomes the menu, so the first page leaves it out. `docsContents` in `src/docs.ts` reads the section, and fails on anything but `###` headings and links to pages.

On a narrow window, the menu is a card over the page. It's a popover, which the browser opens and closes.

A comment on its own, and a section with nothing in it but comments, are left out of the docs as they are on the project page.

### Addresses

`install.md` becomes `docs/install/index.html`, so its address is `docs/install/`. That doesn't change if the project moves its docs to Astro. If two pages would have the same address, `build site` stops and names them both.

Every link in the docs is relative, so they work at any address. A heading's id follows GitHub's rules rather than `src/slug.ts`, so a link such as `settings.md#look-up-a-setting` works on GitHub and on the site. The ids in the template start with `docs-`, so they don't match a heading's.

### Preview

An address such as `docs/install/` needs a server, and `bartleby preview site` is one. `src/server.ts` uses the server that comes with Node. Only your own computer can open the site, unless you pass `--host`.

It serves `_site/` at the path in `page_url`, such as `/project/`, so a link that would break on GitHub Pages breaks there too. With no `page_url`, it serves the site at `/`. For a missing address under that path, it shows `404.html`, as GitHub Pages does. If there's no `404.html`, the answer is plain text. If its port, 1853, is taken, it uses a free one.

## Shared links

The page's address comes from `page_url` in `bartleby.toml`, such as `https://you.github.io/project/`. `bartleby new`, `add site`, and `init` ask for the project's repository first. When it's on GitHub, they offer its GitHub Pages address. Like every setting `build site` reads, a missing `page_url` is an error.

The address goes in the page's canonical link and its Open Graph tags, which point to `social-preview.png`. Social sites and chat apps need a full address for that picture, which is why the setting is required.

### The social preview

`src/social-preview.ts` draws a 1200 × 630 picture in the page's dark theme: the name in Charter, the tagline under it in muted ink, and the address in the accent's link color. A custom accent's address uses ink, as its links do on the page. The name shrinks to fit, and the tagline wraps to three lines at most.

All the text is in the bundled Charter, so the picture comes out the same on every computer. Charter covers Western European languages, such as English, Swedish, and Italian. A character it doesn't have, such as Polish ź, Greek, or an emoji, is left out, and `build site` warns which ones.

## Publishing

`bartleby add site` writes a Pages workflow, `pages.yml`, that runs when you push a version tag such as `v0.1.0`, or when you run it from the Actions tab. It installs the newest Bartleby release in the range the project was made with, builds the page, and publishes it with GitHub Pages. Before 1.0, that range doesn't include the next minor version. To move to it, run `bartleby update`. From 1.0, the range includes every later 1.x.

The workflow can't change two repository settings itself, so `add site` prints them as next steps: set the Pages source to GitHub Actions, and let version tags deploy to the github-pages environment. It also links to [Set up GitHub Pages with the gh CLI](../github-pages.md), which does the same from the command line. Keep that guide in step with the steps `add site` prints.

### A demo with its own build step

Replace the workflow's `npx` line with your own steps, such as `npm ci` and then `npm run site`. In that script:

1. Build the demo into a directory in `site/` that git ignores, such as `site/demo/`.
2. Run `bartleby build site`, which copies the demo into `_site/` with the rest of `site/`.

Don't build the demo into `_site/` before you run `bartleby build site`. Bartleby can't tell a demo's file from one left over from an earlier build. It would warn about the demo's files every time, even in a fresh checkout.

If a script has to add files to `_site/` itself, have it delete `_site/`, run `bartleby build site`, and then add them. `bartleby preview site` shows the result, because it doesn't build again.

To give the script Bartleby, add `@codesue/bartleby` to the project's `devDependencies`. From then on, `bartleby update` doesn't set the version the workflow runs, and `bartleby check` says that it didn't compare the workflow.

## Bartleby's own page

Bartleby's page is built from this repository with the code you're working on, not from npm. Its own `pages.yml` runs the same build as CI. Build it and check its HTML:

```sh
npm run site
```

To do the same and then serve the page locally:

```sh
npm run preview
```

If the HTML has a problem, the preview doesn't start. To open the page on another device on your network, such as a phone, pass `--host`:

```sh
npm run preview -- --host
```

### Bartleby's docs

The same build makes Bartleby's docs from `docs/index.md` and the guides it lists. The guides in `docs/dev/` are for changing Bartleby, so they aren't under Contents, and `build site` says that it left them out.

### The page's HTML

The HTML for the demo, The look, and the voice checker is in `site/index.md`, with the page's words. `site/demo.js` finds elements by their `id`, so keep the two in step. The script also has the list of commands under Install. `test/own-page.test.ts` fails if an element or a command is missing.

The voice checker isn't wide, so Markdown ends its HTML at a blank line. Keep blank lines out of it.

### The Docs section

The Docs section lists the guides people look up most, not all of them. The docs menu lists the rest. Link to a guide by its Markdown file, and `build site` turns the link into its address on the site.

### The Writing section

The page lists every post about Bartleby on codesue.com, newest first. We update the list by hand:

1. Check that the post opens in a private browser window, so a draft never gets listed.

2. On main, add the post to the top of the list in `site/index.md`:

   ```md
   - [POST_TITLE](POST_URL)
   ```

   Replace `POST_URL` with the post's address and `POST_TITLE` with its title. For the first post, replace the sample line, and remove the comment marks around the section. Then commit and push the change.

3. To show the post before the next release, [pick the commit onto the release branch](../../RELEASING.md#pick-the-fix-onto-the-release-branch) and push it. Then [republish the page](../../RELEASING.md#republish-the-page).

If a post is renamed or moved, change its line. If a post is removed, delete its line. Then republish the page the same way.

### The Try it demo

The demo on the page is a simulation in `site/demo.js`. It doesn't run Bartleby. Instead, it replays what the real commands print and write, recorded in `site/demo-data.js`.

`scripts/demo-data.ts` makes that recording. It runs `bartleby new` and `bartleby add icon` with sample values, then swaps the values for markers that the demo fills in with what someone types. Rerecord it after you change anything those commands print or write:

```sh
npm run demo:record
```

`test/demo-data.test.ts` fails until you do, so the demo can't fall behind.

Keep the demo simple. Add no new controls or question forms. Where it needs to show more, record real output.

## bartleby.css

`assets/bartleby.css` is the only place colors and type are defined. Every project copies it, so a change here reaches every project's page.

- `src/tokens.ts` reads the accent colors from it for the favicons.
- `test/tokens.test.ts` checks that each accent's text color, `--ink`, and `--ink-muted` pass WCAG AA contrast in both themes.
- The [styles guide](../styles.md) lists every class, custom property, and data attribute. When you add one, add it there too. `test/styles.test.ts` fails until you do.
- No test opens a browser. After you change how something looks, or change `copy-buttons.js`, check it in both themes, at desktop and phone widths. Check fields on an iPhone or in the iOS Simulator too, because date fields and menus have their own rules there.
- Biome formats the CSS, with one property per line.

The roles behind the colors and type are in [Identity](../identity.md).
