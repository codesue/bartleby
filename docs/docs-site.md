# Add a docs site

`bartleby build site` can turn your project's docs into pages next to its project page, in the same look. The Markdown stays in `docs/`, where people reading on GitHub can find it too.

## Set it up

1. Add the docs:

   ```sh
   bartleby add docs
   ```

   It writes a first page to start from, in `docs/index.md`, and saves `docs_directory = "docs"` in `bartleby.toml`. If the project has no [project page](github-pages.md), it adds that too, and asks what `bartleby add site` asks.

2. Write the first page. Describe how to install your project and try it, then list your other pages:

   ```md
   # Get started with Lantern

   Lantern shows the feeds you follow as one calm list.

   ## Install Lantern

   1. Install Node 24 or later.
   2. Run `npm install -g lantern`.

   ## Guides

   - [Add a feed](guides/feeds.md)

   ## Reference

   - [Commands](commands.md)
   ```

3. Link to the docs from the project page. Add this to `site/index.md`:

   ```md
   [Read the docs](../docs/index.md)
   ```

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

   It also prints links for the other device. Anyone on your network can open them until you stop the server. On those links, a Copy button selects the code instead of copying it, because browsers only let a page copy over HTTPS or from `localhost`.

The Pages workflow publishes the docs with the page.

## List your pages

Only the pages that `docs/index.md` lists are on the site. `build site` names each one it leaves out.

- **To add a page,** start a bullet with a link to it. The bullets set the order of the pages, and what the contents call each one.
- **To group pages,** put a `##` heading above their list.
- **To write steps,** use a numbered list. It adds nothing to the contents.

The contents start with `index.md`, which they call **Getting started** in every project. The name above them goes to the project page.

On a wide window, the first page leaves out a group that has only links to pages, because the contents are right beside it. Anything else you write there shows.

## Write a page

Start each page with a `#` heading. Its first paragraph is its description in search results and shared links.

Each block of code gets a Copy button.

To leave yourself a note, write a comment on its own. It stays off the page. So does a `##` section with nothing in it but comments, and `build site` warns you which ones.

## Link to other files

Link to a page by its Markdown file, as you would on GitHub. The project page, `site/index.md`, follows the same rules:

| A link to | Goes to |
| --- | --- |
| A page that `index.md` lists, such as `commands.md#output` | That page |
| The project page, `../site/index.md` | The project page |
| Another file in `site/`, such as `../site/demo.html` | That file on the site |
| Any other file in the project, such as `../CHANGELOG.md` | The file on GitHub |
| An image in the docs directory | The image, which Bartleby copies |
| A file that doesn't exist | Nothing. `build site` stops and names the link |

Bartleby changes only links and images written in Markdown. In HTML, write the address that the page should have. `install.md` becomes `docs/install/`, so an image next to it is at `../logo.png`.

## What it leaves out

- **Search and colored code.** If your docs need them, build the docs with a tool made for that. The Markdown can stay as it is.
- **Some of GitHub's Markdown.** Footnotes, task lists, and alerts such as `[!NOTE]` show as plain text.
