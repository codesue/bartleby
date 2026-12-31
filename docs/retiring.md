# Retire a project

When you stop working on a project, tell the people who use it. `bartleby retire` puts a notice in the README, the changelog, and the project page. Then it prints the commands that publish the page and archive the repository.

The notice covers when you stopped, which version is the final release, and that you won't fix bugs or publish updates. For a project called Lantern, it looks like this:

> **Retired.** I stopped working on Lantern on March 2, 2028. You can still use 0.2.0, the final release, but I won't fix bugs or publish updates. The repository is read-only.

If you're only taking a break, you don't need to retire the project. `bartleby check` can help you [pick it up again](maintaining.md#come-back-after-a-break).

## Before you start

- **Release what's ready.** If there are changes under Unreleased that people should have, [release them](releasing.md) first. After you retire the project, `bartleby release` won't run.
- **Answer or close open issues.** Nobody can comment on them after you archive the repository.
- **Decide what to recommend.** If another project does something similar, the notice can link to it.

## Add the notice

1. Switch to main. Bartleby adds the notice only there.

2. See what would change:

   ```sh
   bartleby retire --dry-run
   ```

3. Add the notice:

   ```sh
   bartleby retire
   ```

   Bartleby asks for a project to recommend, and you can leave that empty. It takes the final release from `CHANGELOG.md`, and uses today as the date. To set them yourself, use `--final-release` and `--date`.

4. Read the notice in `README.md` and `site/index.md`. If you'd put it another way, edit it.

Bartleby also saves the details in [`bartleby.toml`](settings.md#retirement).

## Publish the notice and archive the repository

Run the commands that Bartleby printed, in order:

1. Commit the notice and push it.
2. Publish the project page.
3. If the project is on npm, deprecate the package, so npm shows a message to anyone who installs it. If it's on PyPI, archive the project there.
4. When the page shows the notice, archive the repository. It becomes read-only, and people can still read and download the code.

If you want to finish later, the steps are also in `.bartleby/drafts/farewell/next-steps.md`.

## Write a farewell

A farewell post is a chance to explain why you're stopping, and what you learned. Start one with:

```sh
bartleby draft post farewell
```

There's a short version for Mastodon and Bluesky, and one for a newsletter:

```sh
bartleby draft microblog farewell
bartleby draft newsletter farewell
```

To link to the post from the project page, [add it to the Writing section](writing.md#list-your-posts-on-the-project-page) and publish the page before you archive the repository. You can't push changes to an archived repository.

## If you change your mind

1. If you archived the repository, unarchive it:

   ```sh
   gh repo unarchive OWNER/REPO
   ```

   Replace `OWNER` with your GitHub username or organization, and `REPO` with the repository's name.

2. Delete the notice from `README.md` and `site/index.md`, and the Retired section from `CHANGELOG.md`.

3. In `bartleby.toml`, delete `retired_on`, `final_release`, `alternative`, and `alternative_url`.

4. Commit the changes, push them, and publish the page again.

If you deprecated the package on npm or archived it on PyPI, undo that there too.
