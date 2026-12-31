# Write your project page

A project page shows people what you made and how to try it. You write the page in Markdown, in `site/index.md`. Bartleby turns it into a web page with your project's colors, an icon, and a picture for shared links.

`bartleby new` starts the page for you. To add one to a project you already have, run:

```sh
bartleby add site
```

## Write the page

The `#` heading is the page's title, and the tagline from `bartleby.toml` goes under it. Each `##` heading starts a section, with the heading as a small label beside the text.

A new page has an introduction and two sections to fill in, Install and Usage. Rename the sections, or add others, to suit the project.

- **Start with what it does.** Describe it in a sentence or two, before you explain how it works.
- **Show it working.** Near the top, put a command and its output, a screenshot, or a demo.
- **Keep Install short.** Give the command, and anything people need first.
- **Leave the details to your docs.** When a section gets long, move it to a guide and link to it.

To leave yourself a note, write a comment on its own. It stays off the page. So does a section with nothing in it but comments, so you can publish the page before you've written everything.

## Preview the page

Build the page, then open it on your computer:

```sh
bartleby build site
bartleby preview site
```

Open the link that Bartleby prints. To see a change, run `bartleby build site` in another terminal, then refresh the page.

## Add a picture

1. Put the picture in `site/`, next to the page.

2. Add it where it helps most:

   ```md
   ![DESCRIPTION](PICTURE)
   ```

   Replace `PICTURE` with the file's name, such as `feeds.png`, and `DESCRIPTION` with what the picture shows, for people who can't see it.

To make a picture wider than the text, use a [wide figure](styles.md#page-layout). To show a different picture in the dark theme, add [light and dark images](styles.md#light-and-dark-images).

## Add a demo

A demo lets people try your project before they install it. You can use HTML anywhere in `site/index.md`, so a demo can go right on the page.

1. In `site/index.md`, add the demo's HTML. To make it span the whole page, use a figure with the class `wide-figure`:

   ```html
   <figure class="wide-figure">
     <div id="demo"></div>
   </figure>
   ```

2. Put the demo's script and styles in `site/`. `bartleby build site` copies them next to the page.

3. Load both in `site/head.html`. Bartleby adds what's in this file to the page's `<head>`:

   ```html
   <link rel="stylesheet" href="demo.css">
   <script src="demo.js" defer></script>
   ```

To match the rest of the page in both themes, use the classes and colors in [Styles in bartleby.css](styles.md).

### Optional: Build the demo with the page

The Pages workflow builds the page with one command. If your demo has its own build step, have the workflow run a script of yours instead.

1. Give the project its own copy of Bartleby:

   ```sh
   npm install --save-dev @codesue/bartleby
   ```

   From then on, update Bartleby here as you update your other packages. `bartleby update` no longer sets the version that the workflow runs, and `bartleby check` lists the workflow as not compared. You can [ignore that warning](settings.md#ignore-a-warning).

2. Write a script that builds the demo into a directory in `site/`, such as `site/demo/`, and then runs `bartleby build site`. For example, in `package.json`:

   ```json
   "scripts": {
     "site": "BUILD_COMMAND && bartleby build site"
   }
   ```

   Replace `BUILD_COMMAND` with the command that builds your demo.

3. Add the demo's directory to `.gitignore`.

4. In `.github/workflows/pages.yml`, replace the `npx` line with these:

   ```yaml
   - run: npm ci
   - run: npm run site
   ```

Don't build the demo into `_site/`. Bartleby can't tell the demo's files from ones left over from an earlier build, so it would warn you about them every time. If your script has to add files to `_site/` itself, have it delete `_site/`, run `bartleby build site`, and then add them.

## Link to your docs and posts

A new page ends with two sections in comments, Docs and Writing. When you have something to list, remove the comment marks around the section.

- **Docs** lists the guides that people look up most. [Add a docs site](docs-site.md#set-it-up) has the format.
- **Writing** lists your posts about the project. For how to add one, see [Write about your project](writing.md#list-your-posts-on-the-project-page).

You can also [choose the links in the footer](settings.md#choose-the-footers-links), such as the code and the changelog.

## Publish the page

If you haven't published the page before, [set up GitHub Pages](github-pages.md) first. After that, the page is published each time you [release a new version](releasing.md).

To fix the page between releases, follow "Republish the page" in your project's `RELEASING.md`.
