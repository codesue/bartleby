# Make your repository public

When you make a repository public, people can see everything in it: the code, every earlier version of it, the issues, and the logs of past workflow runs. You can make it private again, but that doesn't take back copies that people already made.

This guide covers what to check first, how to make the repository public, and what to turn on afterward. If your repository has been public from the start, use it to find anything you missed.

You need the [gh CLI](https://cli.github.com/), signed in to an account that's an admin of the repository. In each command, replace `OWNER` with your GitHub username or organization, and `REPO` with the repository's name.

## Before you make it public

### Finish the writing

1. In the project's directory, run:

   ```sh
   bartleby check
   ```

   Fix the problems, and write anything listed under "Still to write."

2. Read the README as someone who has never heard of the project. It should cover what the project does, how to install it, and how to try it.

### Try it as a newcomer

1. Clone the project into a new directory, away from your own copy:

   ```sh
   git clone https://github.com/OWNER/REPO.git newcomer
   ```

2. Follow the README from top to bottom, and do only what's written there. If you get stuck, or have to remember a step, add it to the README.

If you can, ask someone who hasn't seen the project to do this instead. They'll notice what you've stopped seeing. While the repository is private, invite them to it first.

### Check what isn't yours

- **Code:** find anything you copied or adapted from another project. Its license has to let you share it, and has to fit the license you chose. Most licenses require you to keep a copyright notice.
- **Words:** rewrite text that's too close to its source, or quote it and link to it.
- **Fonts, pictures, and data:** check that you can share the files themselves, not only use them.

If a coding agent wrote part of the project, check that part too.

### Decide on a license

A license gives people permission to use, change, and share your code. Without one, people on GitHub can still view and fork a public repository, but you keep all other rights. A new project has no license unless you chose one.

To add a license now:

1. Write the license file:

   ```sh
   bartleby init --add github --license LICENSE_ID
   ```

   Replace `LICENSE_ID` with `MIT` or `Apache-2.0`. If Bartleby asks about the pull request template, pick **Yes**, unless you've edited it. The old one has a note that you don't accept pull requests.

2. In `README.md`, replace the Copyright section with a License section, such as this one for the MIT License:

   ```md
   ## License

   Lantern is released under the [MIT License](LICENSE).
   ```

3. Under Contributing in `README.md`, take out the note that the project has no license. Then write whether you accept pull requests.

4. Look for another license in `package.json` or `pyproject.toml`:

   ```sh
   bartleby check
   ```

   If Bartleby lists one that doesn't match, change it.

To help you decide, GitHub has [a guide to choosing a license](https://choosealicense.com/).

### Look for security problems

- **Input:** if the project reads files, addresses, or text from other people, check what happens when someone sends something harmful.
- **Commands and files:** check that nobody else can choose which command the project runs, or which file it reads or replaces.
- **Passwords and keys:** check that the project doesn't print them, log them, or save them where others can read them.

If you use npm, look for known problems in your dependencies:

```sh
npm audit
```

Then read `.github/SECURITY.md`. It should cover what counts as a security problem in your project.

### Look for secrets and private details

A password that you deleted last year is still in the git history. GitHub looks for keys in public repositories, but by then, other people can find them too.

1. Get every branch from GitHub:

   ```sh
   git fetch
   ```

2. Install a secret scanner, such as [Betterleaks](https://github.com/betterleaks/betterleaks). Then scan every commit on every branch:

   ```sh
   betterleaks git .
   ```

   The results show each password or key in full, so don't paste them anywhere. Some results might be false alarms, such as a sample password in a test.

3. If a password or key is real, [revoke it](#if-you-find-a-password-or-key) before you do anything else.

4. List the names and email addresses in your commits:

   ```sh
   git log --all --format='%an <%ae>' | sort -u
   ```

   Everyone can see these too. To hide your address from now on, use [the one that GitHub gives you](https://docs.github.com/en/account-and-profile/setting-up-and-managing-your-personal-account-on-github/managing-email-preferences/setting-your-commit-email-address).

5. Look through what a scanner can't judge: issues and pull requests, even closed ones, and the logs in the **Actions** tab. Look for other people's names, private addresses, and anything from work. You can [delete a workflow run](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/delete-a-workflow-run) and its logs.

#### If you find a password or key

Revoke it where you created it, and make a new one. After that, the old one is harmless, and you can usually leave it in the history.

Rewrite the history only for something you can't revoke, such as someone's home address. It changes the commits that other people's copies depend on, so read [GitHub's guide to removing sensitive data](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository) first.

## Make the repository public

Run this command:

```sh
gh repo edit OWNER/REPO --visibility public --accept-visibility-change-consequences
```

The long flag confirms that you know what changes:

- Anyone can see and fork the code.
- Anyone can see the history and logs of your workflows.
- The repository loses its stars and watchers.

To learn more, see [GitHub's guide to repository visibility](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility).

## After it's public

Some settings work only in a public repository, at least on some of GitHub's plans. Do these soon after you make the change.

### Turn on private vulnerability reporting

If the project has a `.github/SECURITY.md` from Bartleby, it links to a form for reporting a security problem in private. The form works only after you turn it on:

```sh
gh api -X PUT repos/OWNER/REPO/private-vulnerability-reporting
```

### Set up GitHub Pages

On GitHub's Free plan, a private repository can't have a page. If you were waiting for that, [set up GitHub Pages](github-pages.md) now.

### Add a reviewer for PyPI

If you publish to PyPI, do this before you push another version tag. Without a reviewer, the release goes to PyPI as soon as you push the tag. [Add yourself as a reviewer](publishing.md#add-yourself-as-a-reviewer) has the steps.

On the Free plan, [limit the environments to version tags](publishing.md#limit-the-environments-to-version-tags) first, because a private repository can't have environments there.

### Add links to the footer

People can now open links to the code, the changelog, and issues, so [add them to the footer](settings.md#choose-the-footers-links) of the project page and the docs.

The links appear the next time you publish the page. To publish it before the next release, follow "Republish the page" in your project's `RELEASING.md`.

### Check every link

In a private browser window, where you aren't signed in, open the README on GitHub, the project page, and the docs. Then open each link.

If a link to GitHub leads to a page that isn't found, it might go to a repository that's still private. Links to open an issue or to report a security problem lead to a sign-in page, and that's fine.

### Optional: Protect main and your version tags

A ruleset can stop you from deleting a branch or tag, or replacing its history, by mistake. On the Free plan, rulesets work only in public repositories.

In the repository's **Settings**, under **Rulesets**, make one for main that blocks deletions and force pushes. Make another for tags that match `v*` that blocks updates and deletions. Set both to **Active**. [GitHub's guide to rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository) has the steps.

## Tell people about it

When the links work, [write about your project](writing.md).
