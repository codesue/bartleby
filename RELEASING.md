# Releasing

How to release a new version of Bartleby.

1. List what changed under Unreleased in `CHANGELOG.md`.
2. Run `bartleby release`. It asks for the version, sets it in the version files, moves what's under Unreleased under the new version, and writes the release notes to `dead-letter-office/`.
3. Check the release notes, then run the commands it prints: commit, tag, push, create the GitHub release and publish. Bartleby doesn't run them for you.
4. If the release is worth announcing, run `bartleby draft microblog release --release-version <version>` and `bartleby draft newsletter release --release-version <version>`. Finish the drafts, then post and send them yourself.

To test a release candidate first, pass a version such as `0.1.0-rc.0` to `bartleby release`. It sets the version and writes release notes, and leaves what's under Unreleased where it is.

For a blog post about a release, such as a launch post, run `bartleby draft post release --release-version <version>`.

For Bartleby itself, CI packs the package on every push, so a release candidate needs no tag. After pushing a candidate, download the `package` artifact from that CI run, unzip it and install the `.tgz` inside with `npm install -g`. Pushing the release's tag also publishes the project page.
