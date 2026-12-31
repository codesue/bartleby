# Add a docs site

`bartleby build site` can turn your project's docs into pages next to its project page, in the same look. The Markdown stays in `docs/`, where people reading on GitHub can find it too.

## Set it up

1. Add the docs, unless you made the project with `bartleby new` or added them with `bartleby init`:

   ```sh
   bartleby add docs
   ```

   It writes a first page to start from, in `docs/index.md`, and saves `docs_directory = "docs"` in `bartleby.toml`. If the project has no [project page](github-pages.md), it adds that too, and asks what `bartleby add site` asks.

2. Write the first page. Describe what your project does, how to install it, and how to try it. Then list your other pages under Contents:

   ```md
   # Get started with Lantern

   Lantern shows the feeds you follow as one calm list.

   ## Install Lantern

   1. Install Node 24 or later.
   2. Run `npm install -g lantern`.

   ## Contents

   ### Guides

   - [Add a feed](guides/feeds.md)

   ### Reference

   - [Commands](commands.md)
   ```

3. Link to the docs from the project page. In `site/index.md`, add a Docs section, or remove the comment marks around the one that's there:

   ```md
   ## Docs

   - [Getting started](../docs/index.md): Install it and try it.
   - [GUIDE_TITLE](../docs/GUIDE.md): GUIDE_DESCRIPTION
   ```

   Replace `GUIDE` with the guide's path in `docs/` without `.md`, such as `guides/feeds`, `GUIDE_TITLE` with a short title, and `GUIDE_DESCRIPTION` with what the guide helps people do.

   Add a line for each guide that people look up most. On the page, the descriptions line up next to the links, without the colons.

4. Preview the page and the docs locally:

   ```sh
   bartleby build site
   bartleby preview site
   ```

   It prints a link to each. To see a change, run `bartleby build site` in another terminal, then refresh the page.

   To open the site on another device on your network, such as a phone, add `--host`:

   ```sh
   bartleby preview site --host
   ```

   It also prints links for the other device. Anyone on your network can open them until you stop the server. On those links, a **Copy** button selects the code instead of copying it, because browsers only let a page copy over HTTPS or from `localhost`.

The Pages workflow publishes the docs with the page.

## List your pages

`docs/index.md` lists your other pages in a section called Contents. The site shows that section as a menu on every page, and leaves it out of the first page. On GitHub, it's a list like any other.

- **To add a page,** add a bullet with a link to it. The menu uses the link's text and the order of the list.
- **To group pages,** put a `###` heading above their list.

Each bullet holds only a link to a page in `docs/`. If there's anything else under Contents, such as a sentence or a link to another site, `build site` stops and names the line. `bartleby check` names every such line.

Only the pages under Contents are on the site. `build site` names each page it leaves out, and lists any links to it. If you leave pages out on purpose, you can [ignore the warning](settings.md#ignore-a-warning) for those pages or their directory.

The menu starts with `index.md`, which it calls **Getting started**. To choose another name, add a link to `index.md` under Contents:

```md
### Start

- [Install Lantern](index.md)
- [Add a feed](guides/feeds.md)
```

The link also sets the page's place in the menu. To keep the page at the top, above the groups, put its link before the first `###` heading.

The name above the menu goes to the project page.

## Write a page

Start each page with a `#` heading. Its first paragraph is its description in search results and shared links.

On a wide window, a page with two or more `##` headings lists them next to the text, under **On this page**.

Each block of code gets a **Copy** button.

If a page starts with settings for another tool, between `---` lines, the site leaves them out.

To leave yourself a note, write a comment on its own. It stays off the page. So does a `##` section with nothing in it but comments. `build site` warns you which ones, and `bartleby check` lists them under "Still to write."

## Search

After you add a second page to your docs, every page has a **Search** button. You can also press Ctrl+K, or Command+K on a Mac.

`build site` writes the text of your pages to `_site/_bartleby/search.json`. The browser gets that file from your site when someone opens search, so nothing goes to another service.

- **Every word has to match.** If a word isn't in your docs, search looks for a similar word.
- **Titles come first,** then headings, then the rest of the text.

Search needs JavaScript. Without it, there's no **Search** button, but the menu still lists every page.

Search works best in docs with up to about 300 pages. In larger docs, the first search can take several seconds on a slow phone. If your docs have more than 300 pages, you can build them with a tool made for large sites. The Markdown can stay as it is.

## Link to other files

Link to a page by its Markdown file, as you would on GitHub. The project page, `site/index.md`, follows the same rules:

| A link to | Goes to |
| --- | --- |
| A page under Contents in `index.md`, such as `commands.md#output` | That page |
| The project page, `../site/index.md` | The project page |
| Another file in `site/`, such as `../site/demo.html` | That file on the site |
| Any other file in the project, such as `../CHANGELOG.md` | The file on GitHub |
| An image in the docs directory | The image, which Bartleby copies |
| A Markdown file in the docs directory that isn't under Contents | The file on GitHub. `build site` lists the link, in case you meant to add the page |
| A file that doesn't exist | Nothing. `build site` stops after it lists every broken link |

`build site` gives the file and line of each link it lists. `bartleby check` lists the same links.

Capital letters count, as they do on GitHub. A link to `Setup.md` is broken if the file is `setup.md`.

Bartleby doesn't check the part of a link after `#`, or links to other sites.

Bartleby changes and checks only links and images written in Markdown. In HTML, write the address that the page should have. `install.md` becomes `docs/install/`, so an image next to it is at `../logo.png`.

## Check your docs

To find problems in your docs, and what's left to write, run:

```sh
bartleby check
```

It builds nothing. It lists all the problems it finds at once, such as a broken link, a page with no title, or two pages with the same address, and how to fix each one. It also lists the sections with nothing in them yet, in `index.md` and every page under Contents.

## Replace the 404 page

When someone opens an address that doesn't exist, such as one with a typo, they see a page with links to your project page and your docs. `build site` makes that page for every project, with or without docs.

To use your own page instead, write it in `site/404.html`. `build site` copies it as it is.

Start its links with the path in `site_url`, because the page can appear at any address on your site. If your site is at `https://you.github.io/lantern/`, link to the docs like this:

```html
<a href="/lantern/docs/">Read the docs</a>
```

To see the page, run `bartleby preview site`, then open an address that doesn't exist.

## What it leaves out

- **Colored code.** If your docs need it, build the docs with a tool made for that. The Markdown can stay as it is.
- **Some of GitHub's Markdown.** Alerts such as `[!NOTE]`, task lists, and footnotes show as plain text. A footnote that's only a word or a link can also stop the build, with an error about a broken link. To make a warning stand out, use a block quote without the `[!NOTE]` line.
