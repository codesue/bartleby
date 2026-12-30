# Lock the actions in your workflows

The workflows that Bartleby writes name each action by its version tag, such as `actions/checkout@v7`. A tag can move, so the same workflow can run different code from one day to the next.

GitHub can lock each action to an exact commit instead. It reads the commits from a lockfile, `.github/workflows/actions.lock`, that you keep in the repository. Locking is optional, and your workflows run without it.

You need the [gh CLI](https://cli.github.com/), signed in to GitHub.

## Lock the actions

1. Install GitHub's extension for the gh CLI:

   ```sh
   gh extension install github/gh-actions-lock
   ```

2. In the project's directory, lock the actions in every workflow:

   ```sh
   gh actions-lock
   ```

   This command writes the lockfile. It also changes each tag in your workflows to a full version, such as `v7.0.1`. `bartleby check` and `bartleby update` leave those versions as they are.

   If the project publishes to PyPI, the command also prints that it can't follow a workspace-local action. You can ignore that message.

3. Commit the lockfile and the workflows together:

   ```sh
   git add .github/workflows
   git commit -m "chore: lock the actions"
   ```

## Keep the lockfile up to date

Every action that a locked workflow uses must be in the lockfile. After you add or delete a workflow, or change an action, update the lockfile:

```sh
gh actions-lock
```

Then commit the lockfile with the workflows. If a Bartleby command writes an action that isn't in the lockfile, it prints a step to run `gh actions-lock` again.

When Dependabot moves an action to a new version, it updates the lockfile too. If your project doesn't use Dependabot yet, `bartleby add github` writes a `dependabot.yml` that turns it on.

## What the lockfile doesn't cover

- Container images, such as the one that publishes to PyPI.
- Packages that a workflow installs with npm or pip.
- Reusable workflows from other repositories.

To learn more, see GitHub's guide to [workflow dependency lockfiles](https://docs.github.com/en/actions/concepts/security/workflow-dependency-lockfiles).
