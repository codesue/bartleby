# Releasing

How to release a new version of Bartleby.

We cut releases from a release branch, one for each minor version, such as `release/0.1`. The release candidates, the release commit, and the tag live there, so main never holds a release version. We land changes on main first and cherry-pick them onto the release branch. After a release, we bring the release commit into main with the next dev version.

The commands below use 0.1.0 as the example. Change the versions to the ones you're releasing.

## Before the first release

### Set up the project page

In the repository's **Settings**:

1. Under **Pages**, set **Source** to **GitHub Actions**.
2. Under **Environments**, open **github-pages** and add a tag rule with this pattern, so a version tag can publish the page:

   ```text
   v*
   ```

3. In the same environment, add a branch rule with this pattern, so you can republish the page from a release branch:

   ```text
   release/*
   ```

## After the first release

### Set up publishing to npm

The Publish workflow, `publish.yml`, stages each release on npm. npm's trusted publishing lets it sign in without a stored token, and adds provenance to every release from a public repository. Trusted publishing works only for a package that's already on npm, so we publish the first version by hand.

1. Create the `npm` environment and limit it to version tags:

   ```sh
   gh api -X PUT repos/codesue/bartleby/environments/npm -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
   gh api -X POST repos/codesue/bartleby/environments/npm/deployment-branch-policies -f name='v*' -f type=tag
   ```

   GitHub adds a tag rule only to an environment that uses custom rules. The first command creates `npm` with custom rules in place of the protected-branches limit, and the second adds a rule for tags that match `v*`.

2. Skip this step while the repository is private: on the Free, Pro, and Team plans, GitHub offers required reviewers only for public repositories. After the repository is public, open `npm` in the repository's **Settings**, under **Environments**, and add required reviewers. Clear **Allow administrators to bypass configured protection rules**, so the run waits for approval even when you push the tag.

3. Add the workflow as the package's trusted publisher. This needs npm 11.15.0 or later and asks for your two-factor code:

   ```sh
   npm trust github @codesue/bartleby --file publish.yml --repo codesue/bartleby --env npm --allow-stage-publish
   ```

   The publisher can stage a version but not publish one, so a version is public only after you approve it on npm. Run this shortly before the next release: npm removes a trusted publisher that hasn't published within 2 days.

4. On npmjs.com, open the package's **Settings**. Under **Publishing access**, choose **Require two-factor authentication and disallow tokens**.

## Release a new minor version

### List what changed

On main, list what changed under Unreleased in `CHANGELOG.md`.

Write one line for each change people will notice, and fold small fixes into the change they belong to. You can start with a sentence or two that sum up the release. The release notes keep the whole section, and drafts about the release start with that summary.

### Start the release branch

```sh
git switch -c release/0.1 main
```

### Test a release candidate

1. Set the version and write the release notes:

   ```sh
   bartleby release 0.1.0-rc.0
   ```

   `bartleby release` writes the notes to `.bartleby/drafts/0.1.0-rc.0/release-notes.md` and leaves what's under Unreleased where it is. Check the notes.

2. Commit and push the new branch:

   ```sh
   git add package.json package-lock.json
   git commit -m "chore: release 0.1.0-rc.0"
   git push -u origin release/0.1
   ```

3. Wait for CI to pass. The Packed install job packs Bartleby, installs the package, and runs every command in scratch projects. On a release branch, the Release candidate job then runs `npm publish --dry-run` and checks that npm would publish exactly the package that Packed install tested. To see what the commands wrote, download the `scratch` artifact from the run's page.

4. Optional: Try the candidate yourself. Install it into a new directory, not globally, so the bartleby you use day to day stays as it is. Find the CI run for your push, then download its package into a new directory:

   ```sh
   gh run list --repo codesue/bartleby --workflow ci.yml --branch release/0.1 --limit 1
   gh run download RUN_ID --repo codesue/bartleby --name package --dir bartleby-0.1.0-rc.0
   ```

   Replace `RUN_ID` with the ID from the list. Then install the candidate in that directory and run it with `npx`:

   ```sh
   cd bartleby-0.1.0-rc.0
   npm init -y
   npm install ./codesue-bartleby-0.1.0-rc.0.tgz
   npx bartleby --version
   ```

   `npm init -y` gives the directory its own `package.json`, so npm installs the candidate there and not in a project above it.

   When you're done, delete the directory. It holds the candidate and everything you tried it on, so there's nothing to uninstall:

   ```sh
   cd ..
   rm -rf bartleby-0.1.0-rc.0
   ```

### Optional: Fix what you find

Fix the problem on main, then cherry-pick the fix onto the release branch and set the next candidate's version:

```sh
git switch release/0.1
git cherry-pick COMMIT
bartleby release 0.1.0-rc.1
```

Replace `COMMIT` with the fix's commit on main. Then commit, push, and test again, from [Test a release candidate](#test-a-release-candidate), with `git push` in place of `git push -u origin release/0.1`.

### Optional: Update what changes with the release

On the release branch, make any change that's true only after the release is out, such as install steps that use npm.

### Set the version

```sh
bartleby release 0.1.0
```

`bartleby release` sets the version, moves what's under Unreleased under 0.1.0, and writes the notes to `.bartleby/drafts/0.1.0/release-notes.md`. Check the notes.

`bartleby release` also prints the commands to commit, tag, push, and publish, and the ones that bring the release into main. It saves them next to the notes, in `next-steps.md`, and doesn't run them for you.

Pushing the tag starts the Publish workflow, which stages the release on npm. If the workflow can't run, stage the release by hand with `npm stage publish`, then approve it as in [Publish](#publish).

### Commit, tag, and push

```sh
git add package.json package-lock.json CHANGELOG.md
git commit -m "chore: release 0.1.0"
git tag -a v0.1.0 -m "chore: release 0.1.0"
git push --follow-tags
```

Pushing the tag also publishes the project page and starts the Publish workflow.

### Publish

1. Wait for CI to pass on the tag.
2. Open the Publish run from the **Actions** tab and wait for it to finish. If `npm` has required reviewers, select **Review deployments**, check `npm`, and approve it first. The run stages 0.1.0 on npm, where it stays private.
3. Find the staged version's ID, then approve it. npm asks for your two-factor code:

   ```sh
   npm stage list @codesue/bartleby
   npm stage approve STAGE_ID
   ```

   Replace `STAGE_ID` with the ID from the list. You can also approve it on npmjs.com.

4. Create the GitHub release:

   ```sh
   gh release create v0.1.0 --notes-file .bartleby/drafts/0.1.0/release-notes.md
   ```

### Optional: Announce the release

Draft a microblog post and a newsletter:

```sh
bartleby draft microblog release --release-version 0.1.0
bartleby draft newsletter release --release-version 0.1.0
```

For a blog post, such as a launch post:

```sh
bartleby draft post release --release-version 0.1.0
```

Finish the drafts, then post and send them yourself. When a blog post is live, [add it to the project page](docs/dev/website.md#the-writing-section).

### Bring the release into main

Follow [Bring a release into main](#bring-a-release-into-main).

## Bring a release into main

Main needs the release's changelog section, at the next dev version. To keep the release version out of main, take the release commit without committing it, then commit once.

### Switch to main

```sh
git switch main
```

### Optional: Pick the release-only changes

If you made changes on the release branch in [Update what changes with the release](#optional-update-what-changes-with-the-release), cherry-pick those commits:

```sh
git cherry-pick COMMIT
```

Replace `COMMIT` with the commit from the release branch. To pick several, list them all.

### Take the release commit

```sh
git cherry-pick --no-commit v0.1.0
```

Check `CHANGELOG.md`, even if it doesn't conflict. If main gained entries meanwhile, git can put them under the release. Keep main's new entries under Unreleased and the release's section below them, holding only what the release shipped.

### Keep main's version files

```sh
git restore --source=HEAD --staged --worktree package.json package-lock.json
```

Restoring the version files also resolves any conflict in them.

### Set the next dev version

```sh
bartleby release 0.2.0-dev.0
```

### Commit and push

```sh
git add CHANGELOG.md package.json package-lock.json
git commit -m "chore: add 0.1.0 to the changelog and set version to 0.2.0-dev.0"
git push
```

## Release a patch

For a fix to 0.1, such as 0.1.1.

### Fix the bug on main

Fix the bug on main, with its changelog entry under Unreleased.

### Pick the fix onto the release branch

```sh
git switch release/0.1
git cherry-pick COMMIT
```

Replace `COMMIT` with the fix's commit on main. If `CHANGELOG.md` conflicts, keep only the fix's entry under Unreleased.

### Release the patch

Release 0.1.1 the same way as a minor version, from [Set the version](#set-the-version).

### Bring the release into main

Follow [Bring a release into main](#bring-a-release-into-main) with `v0.1.1`, but skip [Set the next dev version](#set-the-next-dev-version): main keeps its dev version, such as 0.2.0-dev.0. The fix's entry moves out of Unreleased into the 0.1.1 section. Commit with:

```sh
git add CHANGELOG.md
git commit -m "chore: add 0.1.1 to the changelog"
git push
```

## Republish the page

To publish a page fix between releases, run the Pages workflow from the **Actions** tab and choose the release branch. Don't run it from main: main's page would show the next dev version.
