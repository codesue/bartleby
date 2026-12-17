# Releasing

How to release a new version of Bartleby.

Releases are cut from a release branch, one for each minor version, such as `release/0.1`. The release candidates, the release commit and the tag live there, so main never holds a release version. Afterward, the release is merged back into main with the next dev version.

## Before the first release

In the repo's Settings:

1. Under Pages, set Source to GitHub Actions.
2. Under Environments, open github-pages and add two deployment rules: a tag rule for `v*`, so a version tag can publish the page, and a branch rule for `release/*`, so the page can be republished from a release branch.

## Release a new minor version

1. List what changed under Unreleased in `CHANGELOG.md`, on main.
2. Start the release branch: `git switch -c release/0.1 main`.
3. Test a release candidate:
   1. Run `bartleby release 0.1.0-rc.0`. It sets the version and writes release notes to `dead-letter-office/`, and leaves what's under Unreleased where it is.
   2. Run the commit it prints, then `git push -u origin release/0.1`.
   3. CI packs the package on every push. Download the `package` artifact from that run, unzip it and install the `.tgz` inside with `npm install -g`, then try it.
   4. Run `npm publish --dry-run --tag next --access public` to see what npm would publish: the files, the version and who can install it. It publishes nothing. npm needs `--tag` for a candidate's version.

   Fix what you find on the release branch, and run `bartleby release 0.1.0-rc.1` for another candidate.
4. On the release branch, make any change that's only true once the release is out, such as install steps that use npm.
5. Run `bartleby release 0.1.0`. It sets the version, moves what's under Unreleased under 0.1.0 and writes the release notes.
6. Check the release notes, then run the commands it prints: commit, tag, push, create the GitHub release and publish. Bartleby doesn't run them for you. Pushing the tag also publishes the project page.
7. If the release is worth announcing, run `bartleby draft microblog release --release-version 0.1.0` and `bartleby draft newsletter release --release-version 0.1.0`. Finish the drafts, then post and send them yourself. For a blog post, such as a launch post, run `bartleby draft post release --release-version 0.1.0`.

## Merge the release back into main

Main needs the release's changelog section and fixes, at the next dev version. Merge without committing, set the version, then commit once, so no commit on main has the release version:

```sh
git switch main
git merge --no-ff --no-commit release/0.1
bartleby release 0.2.0-dev.0
git add package.json package-lock.json
git commit -m "chore: merge release/0.1 and set version to 0.2.0-dev.0"
git push
```

If `CHANGELOG.md` conflicts because main gained entries meanwhile, keep both: main's entries under Unreleased, and the release's section below them. Resolve conflicts before running `bartleby release`, which stops when the version files disagree.

## Release a patch

For a fix to 0.1, such as 0.1.1, fix it on `release/0.1` with its changelog entry under Unreleased, and release it there the same way, from step 5. Then merge `release/0.1` into main. Where the version files conflict, keep main's version.

## Republish the page

To publish a page fix between releases, run the Pages workflow from the Actions tab and choose the release branch. Don't run it from main: main's page would show the next dev version.
