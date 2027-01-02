# Keep a project up to date

Two commands help you look after a project. `bartleby check` lists what needs your attention. `bartleby update` brings Bartleby's files up to the version you have.

## Check a project

In the project's directory, run:

```sh
bartleby check
```

It changes nothing. It lists up to three kinds of things:

- **Problems** can stop a release or break your site, such as a missing setting or a broken link. Bartleby prints how to fix each one.
- **Still to write** lists the introductions and sections with nothing in them yet, in the README, the project page, and the docs. It also includes `.github/SECURITY.md`, until you've written what counts as a security problem.
- **Differences** are places where a file no longer matches Bartleby's version, or where two files don't agree. Keep any you meant. To stop listing one, [ignore it](settings.md#ignore-a-warning).

### Check every change in CI

`bartleby check` exits with 1 only if it finds a problem, so you can run it in a workflow. After the step that sets up Node, add:

```yaml
- run: npx --yes @codesue/bartleby@VERSION check
```

Replace `VERSION` with the version of Bartleby you use, such as `0.4.0`.

## Update to a new version of Bartleby

1. Read [Bartleby's changelog](../CHANGELOG.md) for what changed. Until 1.0, a new version can rename a setting or a command.

2. Install the newest version:

   ```sh
   npm install -g @codesue/bartleby@latest
   ```

3. In your project, commit your work, so you can undo any changes that Bartleby makes.

4. See what the update would change:

   ```sh
   bartleby update --dry-run --force
   ```

   With both flags, Bartleby shows the lines that would change in each file, and writes nothing.

5. Update the project:

   ```sh
   bartleby update
   ```

   It asks before it replaces a file. If you've edited a file and want to keep your version, pick **No**.

6. Look over the changes, then commit them.

`bartleby update` covers `RELEASING.md`, the files in `.github/`, and any styles you added with `bartleby add styles`. It also sets the version of Bartleby that builds your project page. It never changes the files that hold your own words: `README.md`, `CHANGELOG.md`, `site/index.md`, and your docs. It leaves `LICENSE` alone too.

## Come back after a break

When you haven't touched a project in months, find out where you left off:

1. Get the latest changes:

   ```sh
   git switch main
   git pull
   ```

2. Look for problems, and for anything you hadn't finished writing:

   ```sh
   bartleby check
   ```

3. Read what's under Unreleased in `CHANGELOG.md`. Those changes aren't in a release yet.

4. If you might have stopped in the middle of something, look for the steps that Bartleby saved:

   ```sh
   ls .bartleby/next-steps/
   ```

   The steps for a release are in a file for its version, such as `0.2.0.md`. The ones for setting up the project are in `setup.md`. Git ignores these files, so they're only on the computer where you ran Bartleby. To read one, run:

   ```sh
   cat .bartleby/next-steps/FILE
   ```

   Replace `FILE` with the file's name, then check that you did every step.

5. [Update to the newest version of Bartleby](#update-to-a-new-version-of-bartleby).

If you're done with the project, [retire it](retiring.md), so people know.

## Keep your dependencies up to date

`bartleby init` and `bartleby add github` write `.github/dependabot.yml`. With it, GitHub's Dependabot opens pull requests each week for new versions of the actions in your workflows. If you publish to npm or PyPI, it covers those dependencies too.

To keep the actions from changing between updates, [lock them](locking-actions.md).
