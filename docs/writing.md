# Write about your project

When you build in public, people follow your project through what you write about it. `bartleby draft` starts a blog post, a newsletter, or a short post for Mastodon and Bluesky. Each draft has notes on what to write and how long to make it.

Bartleby starts the draft, and you write it. It never posts or sends anything.

## Start a draft

1. Run this command:

   ```sh
   bartleby draft FORMAT TEMPLATE
   ```

   Replace `FORMAT` with `post`, `microblog`, or `newsletter`, and `TEMPLATE` with [what it's about](#pick-a-template). For example, to start a short blog post, run `bartleby draft post note`.

   Bartleby asks for anything it needs, such as a title, then prints where the draft is.

2. Write the draft. The notes are in comments, so delete each one when you're done with it.

3. Publish the draft yourself, wherever you post or send your writing.

### Where drafts go

Drafts go in `.bartleby/drafts/`. Git ignores that directory, so an unfinished post doesn't end up in a commit. The drafts are only on your computer, so back up any you want to keep.

To write a draft somewhere else, such as your blog's directory, use `--out`:

```sh
bartleby draft post note --out DIRECTORY
```

Replace `DIRECTORY` with the path to the directory. Git doesn't ignore drafts there.

## Pick a template

| Template | Use it for | Formats |
| --- | --- | --- |
| `note` | One idea, such as a decision you made or a problem you fixed | All three |
| `build` | Something you made, why you made it, and how it works | `post` |
| `essay` | One claim, and your case for it | `post` |
| `release` | What's new in a version | All three |
| `farewell` | Why you're [retiring the project](retiring.md) | All three |

A `post` is a Markdown file for a blog. It starts with a title, date, description, and tags, which many site generators can read. It also has `draft: true`, so remove that line when the post is ready.

A `newsletter` is Markdown too. A `microblog` post is plain text, and Bartleby warns you if it's over 300 characters, the limit on Bluesky.

## Decide what to write about

You don't have to wait for a release. Between versions, you can write about:

- A decision, and what you chose not to do.
- A bug that took a while to find.
- Something you tried that didn't work.
- A part of the project you like, with a screenshot.
- A question from someone who uses the project, and your answer.

If it fits in a sentence or two, make it a microblog post. If it needs an example, write a note.

## Announce a release

1. [Release the version](releasing.md) first, so your post can link to its release notes.

2. Start the drafts you want:

   ```sh
   bartleby draft post release --release-version VERSION
   bartleby draft microblog release --release-version VERSION
   bartleby draft newsletter release --release-version VERSION
   ```

   Replace `VERSION` with the version you released, such as `0.2.0`.

   If that version's section in `CHANGELOG.md` starts with a summary, each draft starts with it too. Rewrite it for the people who'll read the post.

3. Publish the blog post first. Then you can link to it from the other two.

## List your posts on the project page

After a post is live, add it to the Writing section in `site/index.md`, newest first:

```md
- [POST_TITLE](POST_URL)
```

Replace `POST_TITLE` with the post's title, and `POST_URL` with its address.

A new page has this section in a comment. For your first post, remove the comment marks around it. The list changes on the site the next time you [publish the page](project-page.md#publish-the-page).

## Use plain words

Bartleby's own words follow a [voice guide](voice.md). Two of its rules help with any post: open with what the project does, and show evidence instead of adjectives.
