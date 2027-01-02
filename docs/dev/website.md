# Bartleby's website

Bartleby's website is its project page, with a live demo, and its docs. `bartleby build site` builds it, as it does for any project, so [The project page](site.md) covers how that works. This guide covers what's only for Bartleby.

## Build and preview

Bartleby builds its website with the code in this repository, not the package on npm. Bartleby's `pages.yml` runs the same build as CI. Build the website and check the HTML of the project page, the 404 page, and every docs page:

```sh
npm run site
```

To do the same and then serve the website locally:

```sh
npm run preview
```

If the HTML has a problem, the preview doesn't start. To open the website on another device on your network, such as a phone, pass `--host`:

```sh
npm run preview -- --host
```

## The docs

The same build makes Bartleby's docs from `docs/index.md` and the guides it lists. The guides in `docs/dev/` are for changing Bartleby, so they aren't under Contents. We meant to leave them out, so `ignored_warnings` in `bartleby.toml` lists them, and `build site` only counts them.

## The page's HTML

The HTML for the demo, The look, and the voice checker is in `site/index.md`, with the page's words. `site/demo.js` finds elements by their `id`, so if you change an `id`, change it in both files. The script also has the list of accents, the before-and-afters under The voice, and the list of commands under Install. The before-and-afters come from the [voice guide](../voice.md), so change them in both places. `test/website/page.test.ts` fails if an accent or a command is missing, and the [browser tests](testing.md#run-the-browser-tests) fail if an element is.

The voice checker isn't wide, so Markdown ends its HTML at a blank line. Keep blank lines out of it.

## The Docs section

The Docs section lists the guides people look up most, not all of them. The docs menu lists the rest. Link to a guide by its Markdown file, and `build site` turns the link into its address on the site.

## The Writing section

The page lists every post about Bartleby on codesue.com, newest first. Update the list by hand:

1. Check that the post opens in a private browser window, so you never list a draft.

2. On main, add the post to the top of the list in `site/index.md`:

   ```md
   - [POST_TITLE](POST_URL)
   ```

   Replace `POST_URL` with the post's address and `POST_TITLE` with its title. For the first post, replace the sample line, and remove the comment marks around the section. Then commit and push the change.

3. To show the post before the next release, [pick the commit onto the release branch](../../RELEASING.md#pick-the-fix-onto-the-release-branch) and push it. Then [republish the page](../../RELEASING.md#republish-the-page).

If you rename or move a post, change its line. If you remove a post, delete its line. Then republish the page the same way.

## The Try it demo

The demo on the page is a simulation in `site/demo.js`. It doesn't run Bartleby. Instead, it replays what the real commands print and write, recorded in `site/demo-data.js`.

`scripts/demo-data.ts` makes that recording. It runs `bartleby init` and `bartleby add icon` with sample values, then swaps the values for markers that the demo fills in with what someone types. Rerecord it after you change anything those commands print or write:

```sh
npm run demo:record
```

`test/website/demo-data.test.ts` fails until you do, so the demo always matches the commands.

`test/website/demo.browser.test.ts` runs the demo in a browser. After you change `site/demo.js`, run the [browser tests](testing.md#run-the-browser-tests).

Keep the demo simple. Add no new controls or question forms. Where it needs to show more, record real output.

## The Start to finish section

This section follows Lantern, the first project in the demo, after its first day. It has one short stage for each of `draft`, `release`, `check` with `update`, and `retire`, and each stage has a sample of what the command prints or writes.

The samples are typed into `site/index.md`. `test/website/samples.test.ts` runs the commands and fails when a sample doesn't match. When it does, copy the new text from the failure into the page.

- **Release** shows only the start of what the command prints, so the sample fits on a phone.
- **The notice** leaves out its links, so people stay on the page.

Each sample is a `<pre class="sample">` with no `<code>` in it, so it has no **Copy** button. Its styles are in `site/demo.css`.
