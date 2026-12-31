# Release a new version

`bartleby release` sets the version, updates the changelog, and writes the release notes. Then it prints the commands that commit, tag, and publish the release, in order. You run them yourself, so you can check everything first.

Your project's `RELEASING.md` has the full routine, including release candidates and patches. This guide covers an ordinary release. If your project doesn't have the file, add it, along with a changelog:

```sh
bartleby add changelog
```

## List changes as you work

When you make a change that people will notice, add a line under Unreleased in `CHANGELOG.md`:

```md
## Unreleased

Lantern can now follow a feed by its address.

### Added

- `lantern add` follows a feed by its address.

### Fixed

- A feed with no title now shows its address.
```

Start the section with a sentence or two that sum up the release. The release notes keep the whole section, and [posts about the release](writing.md#announce-a-release) start with that summary.

Leave out changes that people won't notice, such as a cleaned-up test.

## Release the version

1. On main, look for problems:

   ```sh
   bartleby check
   ```

   Fix any that it finds, then commit your work.

2. Set the version:

   ```sh
   bartleby release
   ```

   Bartleby offers the likely versions, such as `0.2.0`. After you pick one, it:

   - Sets the version in your project's files, such as `package.json`.
   - Moves everything under Unreleased into a section for the release.
   - Writes the release notes from that section.

   If there's nothing under Unreleased, it stops and changes nothing.

3. Read the release notes in `.bartleby/drafts/VERSION/release-notes.md`. `VERSION` is the version you picked. Edit them if you need to.

4. Run the commands that Bartleby printed, in order. They commit the release, tag it, push the tag, and create the release on GitHub. The last ones bring the new changelog section into main. If you publish a package, the steps for that are there too.

If you stop partway, the steps are also in `next-steps.md`, next to the release notes.

### What the tag starts

When you push the tag, your project's workflows do the rest:

- **The project page and docs** are published again. The first time, [set up GitHub Pages](github-pages.md).
- **The package** goes to npm or PyPI, if your project has a workflow for that. You approve each release before anyone can install it. The first time, [set up publishing](publishing.md).

## Undo a release

Until you commit, you can undo what `bartleby release` changed.

1. Restore the files it updated:

   ```sh
   git restore CHANGELOG.md VERSION_FILES
   ```

   Replace `VERSION_FILES` with the other files it updated, such as `package.json`.

2. Run `bartleby release` again when you're ready. If the release notes exist already, it asks before it replaces them.

After you publish a version, leave it as it is. Fix the problem in a patch, such as `0.2.1`. `RELEASING.md` has the steps.

## Tell people about it

[Draft a post, a newsletter, or both](writing.md#announce-a-release). Each draft links to the release notes, so you don't have to list every change again.
