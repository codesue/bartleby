# The project page

Every Bartleby project can have a one-page site, with docs next to it. You write them in Markdown, and `bartleby build site` turns them into HTML in Bartleby's look. This guide covers how that works, so a change to anything here reaches every project. [Bartleby's website](website.md) covers Bartleby's page, docs, and demo. To write a page, see [Write your project page](../project-page.md).

## What a project commits, and what's built

A project commits only what someone edits: `site/index.md`, anything else in `site/` such as `head.html`, images, or a demo script, and the Pages workflow. The workflow builds everything in `_site/` when it publishes, and you can build it yourself to preview the site. Git ignores `_site/`.

GitHub's `.gitignore` for Python ignores `site/`, because MkDocs builds into it. `bartleby add site` warns when a project's `.gitignore` does, because git would leave the page out.

`bartleby build site` writes these into `_site/`:

- `index.html`, from `site/index.md`, and `site/head.html` if there is one
- `404.html`, the page people see at an address that doesn't exist, unless the project has its own in `site/`
- `_bartleby/`, with `bartleby.css`, `fonts.css`, the fonts, and `copy-buttons.js` from Bartleby's package, and what the docs pages use
- `.nojekyll`, an empty file, unless the project has its own in `site/`
- the favicons, from the project's initial and accent
- `social-preview.png`, the picture a shared link to the page shows
- `docs/`, if `bartleby.toml` has a `docs_directory`
- every other file in `site/`, as it is

Every page preloads `HankenGrotesk-Latin.woff2`, the font for most of its text. Otherwise, the browser would find the font only after it read `fonts.css`. The address in the preload has to match the one in `fonts.css`, or the browser downloads the font twice. We don't preload any other font, because it would compete with that one, and a page might not need it. For how the fonts are split, see [How Bartleby works](architecture.md#fonts).

`_bartleby/` is only for Bartleby's files, so we can change what's in it in any release. If a project has a file in `site/_bartleby/`, `build site` stops. Everything else that Bartleby writes shares `_site/` with the project's files, so after 1.0, put new files in `_bartleby/`. The favicons and `social-preview.png` stay outside it, because other sites and apps save their addresses.

The Pages workflow doesn't need `.nojekyll`. It's for someone who publishes `_site/` from a branch, where GitHub Pages leaves out anything that starts with an underscore unless that file is there.

`build site` replaces files in `_site/` without asking, because nobody edits them. It never deletes one, so a file you remove from `site/` stays in your local `_site/` until you delete it. `build site` warns which files in `_site/` it didn't write. The published page doesn't have them, because the workflow builds into an empty `_site/`.

## How the page is laid out

The page follows one simple shape:

- The `#` heading becomes the title, with the tagline from `bartleby.toml` under it.
- Each `##` heading starts a section, with its heading as a small label beside the text.
- An HTML block with the class `wide-figure`, such as `<figure class="wide-figure">`, spans the whole page. That's where demos go. It runs to its closing tag, past any blank lines. Everything in it is HTML, so Bartleby leaves Markdown in it as you typed it.
- The footer has the project's name and version, the links in [`footer_links`](../settings.md#choose-the-footers-links), and the byline. It's the same on the project page, the docs, and `404.html`. The name and version are one link to the project page, except on that page. Without `footer_links`, the footer has no links to GitHub, because Bartleby can't tell whether people can open the repository. `src/footer.ts` works out the links, and `templates/site/footer.html.njk` lays them out.
- A retired project's page shows a notice under the tagline, in an `aside` with the class `retired`. `bartleby retire` writes it into `site/index.md`, right after the title.
- A new page ends with two parts in comments, which stay off the page until someone removes the comment marks:
  - A Docs section, for the guides people look up most. It's a Markdown list, and each item is a link, a colon, and a description. `build site` takes out the colon and lines up the descriptions next to the links.
  - A Writing section, for blog posts about the project. It's a Markdown list too, and each item is only a link.

The Docs and Writing lists have no bullets, because `build site` gives them the class `link-list`. They get it only in sections with those names. If an item has another form, such as a sentence with no link, the whole list stays an ordinary one. `src/site.ts` has the rules.

A code block takes keyboard focus, so people can scroll a long line without a mouse. A table goes in a box with the class `table-scroll`, which takes focus too, so a wide one scrolls without moving the page. Bartleby changes only code blocks and tables written in Markdown. In your own HTML, add `tabindex="0"` to a `<pre>` that can scroll, and put a wide table in [a box of its own](../styles.md#wide-tables). Biome warns against `tabindex` there, so `biome.json` turns the rule off for the HTML that needs it.

`copy-buttons.js` puts each block of code in a box with a **Copy** button, on the page and in the docs. It leaves out code in a wide figure or in a custom element, such as a live demo's. The [styles guide](../styles.md#copy-buttons) has the rules.

You can use HTML anywhere, so a page can hold a live demo. `build site` leaves out an HTML comment on its own, such as the guidance in a new page. It also leaves out a section with nothing in it but comments, and warns which ones.

Every page has `lang="en"`, because the templates and the byline are in English. There's no setting to change it.

A link or image in the Markdown leads to a file in the project, so it works on GitHub too. On the site, it goes to that file's page or copy, or else to the file on GitHub. HTML in a page stays as it is, so its addresses are the ones on the site. `src/commands/build/links.ts` has these rules, and the docs follow them too.

`build site` works out every link before it writes anything, and reports two kinds:

- **Broken links** go to a file that doesn't exist. `build site` lists them all, then stops.
- **Links that leave the site** go to a Markdown file in the docs directory that isn't under Contents. They work, so `build site` only lists them at the end, with the page it left out. A project can ignore that warning. A link to any other file, such as `CHANGELOG.md`, is meant to go to GitHub, so `build site` doesn't list it.

`bartleby check` reports the same links. Both commands get them from `readSite` in `src/commands/build/site.ts`, which writes nothing. Each link has its line number, because `src/site.ts` adds it to what markdown-it returns.

### Add to the page's head

For a script, a stylesheet, or a tag that belongs in `<head>`, put its HTML in `site/head.html`:

```html
<link rel="stylesheet" href="demo.css">
<script src="demo.js" defer></script>
```

`build site` puts it at the end of `<head>`, after `bartleby.css`, so its styles can override Bartleby's. It uses the file as it is, and doesn't copy it into `_site/`. The docs pages don't use it.

## The 404 page

GitHub Pages shows `404.html` for any address on the site with nothing at it, such as `/project/docs/instal/`. So do most other hosts. The page links to the project page, and to the docs if the project has them. `templates/site/404.html.njk` holds the whole page, with its drawing and the styles for it.

The browser keeps the missing address, so a relative link would start from there and break. Instead, every link to the site starts with the path in `site_url`, such as `/project/`, or `/` for a site at the root. The template calls that path `base`.

To use its own page, a project adds `site/404.html`. `build site` copies that file as it is and doesn't write one. Its links to the site need to start with the same path.

## Docs

With `docs_directory = "docs"` in `bartleby.toml`, `build site` also turns `docs/index.md`, and each page in its Contents section, into HTML in `_site/docs/`. To write a docs site, see [Add a docs site](../docs-site.md). A project has to ask for this, because many projects have a `docs/index.md` that another tool builds, such as MkDocs.

Four files make up the design:

- `templates/site/docs.html.njk` lays out every page.
- `assets/docs.css` holds only the layout. Its colors, fonts, sizes, and **Copy** buttons come from `bartleby.css`.
- `assets/docs.js` starts a long list of contents at the page you're on, and closes the card of contents when the window gets wide enough to show the list beside the page. Without JavaScript, the list starts at the top, and everything else works.
- `assets/docs-search.js` finds and shows the results of a search.

The Contents section becomes the menu, so the first page leaves it out. `docsContents` in `src/docs.ts` reads the section, and notes the line of anything but `###` headings and links to pages. `build site` stops at the first one, and `bartleby check` lists them all.

A link to `index.md` in that section sets the first page's name and place in the menu. Without one, `readDocs` in `src/commands/build/docs.ts` puts the page at the top, as **Getting started**. The **Previous** and **Next** links follow the menu, so the first page has a **Previous** link if it isn't first in the list.

On a narrow window, the menu is a card over the page. It's a popover, which the browser opens and closes. The header stays at the top of the window, so people can always get to **Search** and **Contents**.

On a wide window, **On this page** lists the page's `##` headings to the right of the text. A page with only one doesn't have the list. We leave out `###` headings to keep it short, and nothing marks the section you're in, so the list needs no script. On a narrow window, there's no room for it.

On a wide window, the footer is only as wide as the text. Under the lists beside the text, it would push them up at the bottom of a page, and the name and **Search** would leave the window.

On a wide window, a link to a heading stops with the heading where the title was, in line with the lists on both sides. On a narrow window, it stops just below the header.

The docs leave out a comment on its own, and a section with nothing in it but comments, as the project page does. `build site` and `bartleby check` name the same sections, because both get them from `parseDocsPage`.

### Search

Docs with more than one page have search. With one page, it could only find what's already in view.

`src/search.ts` collects the text under each heading, and `build site` writes it to `_site/_bartleby/search.json`. The browser gets that file the first time someone opens search. The script shows its **Search** button itself, so there's no button without JavaScript.

On a wide window, the **Search** button looks like a field, with the keyboard shortcut for the computer you're on. As gray text, it looked like the name of a group in the menu. On a narrow window, it's an icon and the word, to leave room for a long project name.

The Astro version of the docs has a copy of `assets/docs-search.js`, and writes a `search.json` with the same entries. Only their addresses differ, because each one starts from the directory that `search.json` is in. If you change the script or the entries, change them there too.

After you change the script, run the [browser tests](testing.md#run-the-browser-tests). They try a typo, a word that isn't in the docs, a result on the same page, and one on another page. They can't show an iPhone's keyboard, so try the swipe that puts it away on a phone.

`.htmlvalidate.json` turns off the rule that each form needs a submit button. The card's form has none, because Enter opens the first result.

### Addresses

`install.md` becomes `docs/install/index.html`, so its address is `docs/install/`. That doesn't change if the project moves its docs to Astro. If two pages would have the same address, `build site` stops and names them both.

Every link in the docs is relative, so they work at any address. A heading's id follows GitHub's rules, on the project page too, so a link such as `settings.md#look-up-a-setting` works on GitHub and on the site. `addHeadingIds` in `src/site.ts` has the rules. The rules in `src/slug.ts` are for drafts' file names and for topics. The ids in the template start with `docs-`, so they don't match a heading's.

### Preview

An address such as `docs/install/` needs a server, and `bartleby preview site` is one. `src/server.ts` uses the server that comes with Node. Only your own computer can open the site, unless you pass `--host`.

It serves `_site/` at the path in `site_url`, such as `/project/`, so a link that would break on GitHub Pages breaks there too. With no `site_url`, it serves the site at `/`. For a missing address under that path, it shows `404.html`, as GitHub Pages does. If there's no `404.html`, the answer is plain text. If its port, 1853, is taken, it uses a free one.

## Shared links

The site's address comes from `site_url` in `bartleby.toml`, such as `https://you.github.io/project/`. `bartleby new`, `add site`, and `init` ask for the project's repository first. When it's on GitHub, they offer its GitHub Pages address. Like every setting `build site` reads, a missing `site_url` is an error.

The address goes in the page's canonical link and its Open Graph tags, which point to `social-preview.png`. Social sites and chat apps need a full address for that picture, so the setting is required.

### The social preview

`src/social-preview.ts` draws a 1200 × 630 picture in the page's dark theme: the name in Charter, the tagline under it in muted ink, and the address in the accent's link color. A custom accent's address uses ink, as its links do on the page. The name shrinks to fit, and the tagline wraps to three lines at most.

All the text is in the bundled Charter, so the picture comes out the same on every computer. Charter covers Western European languages, such as English, Swedish, and Italian. `build site` leaves out characters that Charter doesn't have, such as Polish ź, Greek, or an emoji, and warns which ones.

## Publishing

`bartleby add site` writes a Pages workflow, `pages.yml`, that runs when you push a version tag such as `v0.1.0`, or when you run it from the **Actions** tab. It installs the newest Bartleby release in the range the project was made with, builds the page, and publishes it with GitHub Pages. Before 1.0, that range doesn't include the next minor version. To move to it, run `bartleby update`. From 1.0, the range includes every later 1.x.

The workflow can't change two repository settings itself, so `add site` prints them as next steps: set the Pages source to GitHub Actions, and let version tags deploy to the github-pages environment. It also links to [Set up GitHub Pages with the gh CLI](../github-pages.md), which does the same from the command line. When you change the steps `add site` prints, update that guide too.

A site can also be on another host, with no Pages workflow. [Where the site is](cli.md#where-the-site-is) covers what Bartleby does then, and [Publish the site on another host](other-hosts.md) has the steps for people.

A demo can have its own build step. Then the workflow runs the project's script in place of its `npx` line, and `bartleby update` doesn't set the version it runs. [Write your project page](../project-page.md#optional-build-the-demo-with-the-page) has the steps for people.

## bartleby.css

Only `assets/bartleby.css` defines colors and type. Every project copies it, so a change here reaches every project's page.

- `src/tokens.ts` reads the accent colors from it for the favicons.
- `test/tokens.test.ts` checks that each accent's text color, `--ink`, and `--ink-muted` pass WCAG AA contrast in both themes.
- The [styles guide](../styles.md) lists every class, custom property, and data attribute. When you add one, add it there too. `test/website/styles.test.ts` fails until you do.
- No test checks how a page looks. After you change how something looks, or change `copy-buttons.js`, check it in both themes, at desktop and phone widths. Check fields on an iPhone or in the iOS Simulator too, because date fields and menus have their own rules there.
- Biome formats the CSS, with one property per line.

The roles behind the colors and type are in [Identity](../identity.md).
