# Set up publishing to npm and PyPI

A project that Bartleby sets up for npm or PyPI has a workflow, `.github/workflows/publish.yml`, that publishes a release when you push a version tag such as `v0.1.0`. It signs in with trusted publishing, so there's no token in the repository or in GitHub. Each release waits for your approval before anyone can install it.

If your project doesn't have the workflow, add it, along with issue and pull request templates:

```sh
bartleby add github --registries REGISTRIES
```

Replace `REGISTRIES` with `npm`, `pypi`, or `npm,pypi`. If the project has no GitHub repository yet, `bartleby add github` also prints the command that creates one.

This guide covers the setup the workflow can't do itself. Do it once, before the first release that the workflow publishes. To keep the workflow's actions from changing between releases, you can also [lock them](locking-actions.md).

You need:

- The [gh CLI](https://cli.github.com/), signed in to an account that's an admin of the repository.
- Two-factor authentication on your npm and PyPI accounts.
- For npm, npm 11.15.0 or later on your computer.

In each command, replace `OWNER` with your GitHub username or organization, and `REPO` with the repository's name.

## How each release is approved

- **npm:** the workflow can only stage a release. A staged version stays private until you approve it on npm, which asks for your two-factor code.
- **PyPI:** PyPI can't hold a release for approval, so the workflow waits instead. The `pypi` environment in GitHub has you as a required reviewer, and the release goes to PyPI after you approve the run.

GitHub offers required reviewers only for public repositories on its Free, Pro, and Team plans. In a private repository on those plans, the workflow publishes to PyPI as soon as you push the tag, without approval. npm's approval works in any repository.

## Limit the environments to version tags

The workflow publishes from one GitHub environment for each registry: `npm` and `pypi`. Create each one and limit it to version tags, so no branch can publish.

For npm, run:

```sh
gh api -X PUT repos/OWNER/REPO/environments/npm -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/OWNER/REPO/environments/npm/deployment-branch-policies -f name='v*' -f type=tag
```

For PyPI, run the same commands with `pypi` in place of `npm`:

```sh
gh api -X PUT repos/OWNER/REPO/environments/pypi -F 'deployment_branch_policy[protected_branches]=false' -F 'deployment_branch_policy[custom_branch_policies]=true'
gh api -X POST repos/OWNER/REPO/environments/pypi/deployment-branch-policies -f name='v*' -f type=tag
```

GitHub adds a tag rule only to an environment that uses custom rules, so the first command of each pair turns them on. The second adds the rule for tags that match `v*`.

A private repository on the Free plan has no environments. To use them, make the repository public or move to a paid plan, such as GitHub Pro.

## Add yourself as a reviewer

Skip this step while the repository is private, unless your plan offers required reviewers for private repositories. When you [make the repository public](going-public.md), come back to it before you push another version tag.

1. In the repository's **Settings**, under **Environments**, open `pypi`.
2. Select **Required reviewers**, and add yourself.
3. Leave **Prevent self-review** cleared. Otherwise, you can't approve a release you tagged yourself.
4. Clear **Allow administrators to bypass configured protection rules**, so the run waits even when an admin pushes the tag.
5. Select **Save protection rules**.

You can do the same for `npm`, but npm already waits for your approval.

## Set up npm

### Commit package.json and a lockfile

If the project has no `package.json` yet, make one with the same version as `bartleby.toml`:

```sh
npm init --init-version VERSION
```

Replace `VERSION` with the version in `bartleby.toml`, such as `0.1.0-dev.0`.

The workflow installs your dependencies with `npm ci`, which needs a `package-lock.json`, even in a project with no dependencies. If yours doesn't have one, make it, then commit it with `package.json`:

```sh
npm install --package-lock-only
```

### Publish the first version by hand

npm can only trust a workflow for a package that's already on npm. Publish the first version from your computer:

```sh
npm publish --access public
```

npm asks for your two-factor code. `--access public` matters for a scoped package, such as `@you/lantern`, which npm otherwise publishes as private.

When git has no earlier release tag, `bartleby release` prints this step too.

If you push a tag for this version, the workflow runs and its npm job fails, because npm doesn't trust it yet. You can ignore the failed job. The next release goes through the workflow.

### Check the repository in package.json

npm only accepts a release from the repository that `package.json` names. Make sure its `repository` field points to the project's repository on GitHub:

```json
"repository": {
  "type": "git",
  "url": "git+https://github.com/OWNER/REPO.git"
}
```

### Trust the workflow

```sh
npm trust github PACKAGE --file publish.yml --repo OWNER/REPO --env npm --allow-stage-publish
```

Replace `PACKAGE` with the package's name. npm asks for your two-factor code.

The workflow can now stage a version, but not publish one. Run this command shortly before the next release: npm removes a trusted publisher that hasn't published within 2 days.

### Turn off tokens

On npmjs.com, open the package's **Settings**. Under **Publishing access**, choose **Require two-factor authentication and disallow tokens**. The workflow still works, because it doesn't use a token.

If the repository has an `NPM_TOKEN` secret from an older workflow, delete it, and revoke the token on npmjs.com.

## Set up PyPI

### Trust the workflow

How you add the workflow depends on whether the project is on PyPI yet:

- **The project is on PyPI:** on pypi.org, open **Your projects**, select **Manage** next to the project, then select **Publishing**.
- **The project isn't on PyPI yet:** open [Publishing](https://pypi.org/manage/account/publishing/) in your account settings. This adds a pending publisher, and the first release creates the project. A pending publisher doesn't reserve the name, so someone else can still take it first.

Under **GitHub**, fill in:

| Field | Value |
| --- | --- |
| Owner | `OWNER` |
| Repository name | `REPO` |
| Workflow name | `publish.yml` |
| Environment name | `pypi` |

For a pending publisher, also fill in the project's name, as `pyproject.toml` has it.

### Remove old tokens

If the repository has a `PYPI_API_TOKEN` secret from an older workflow, delete it, and remove the token in your PyPI account settings.

## Publish a release

Push the version tag, as `RELEASING.md` describes. The workflow checks that the tag matches the version in `package.json` or `pyproject.toml`, then:

1. For PyPI, on the run's page in the **Actions** tab, select **Review deployments**, check `pypi`, and approve it.
2. For npm, find the staged version's ID, then approve it. npm asks for your two-factor code:

   ```sh
   npm stage list PACKAGE
   npm stage approve STAGE_ID
   ```

   Replace `PACKAGE` with the package's name, and `STAGE_ID` with the ID from the list. You can also approve it on npmjs.com.

`bartleby release` prints these steps too, and saves them in `.bartleby/next-steps/`.
