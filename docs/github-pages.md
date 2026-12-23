# Set up GitHub Pages with the gh CLI

A project made with Bartleby has a workflow that publishes its page with GitHub Pages. Before the page is first published, the repo needs two settings. `bartleby add site` prints how to change them in the repo's Settings. This guide does the same from the command line.

You need:

- The [gh CLI](https://cli.github.com/), signed in to an account that's an admin of the repo.
- The project's repo on GitHub. A private repo needs a paid plan, such as GitHub Pro, and its page is still public.

In each command, replace `OWNER` with your GitHub username or organization, and `REPO` with the repo's name.

## Set the source to GitHub Actions

Run this command first:

```sh
gh api -X POST repos/OWNER/REPO/pages -f build_type=workflow
```

This command turns on GitHub Pages and creates the `github-pages` environment, which decides what can publish the page. At first, only `main` can.

If the command says that GitHub Pages is already enabled, change the source instead:

```sh
gh api -X PUT repos/OWNER/REPO/pages -f build_type=workflow
```

## Let version tags publish the page

```sh
gh api -X POST repos/OWNER/REPO/environments/github-pages/deployment-branch-policies -f name='v*' -f type=tag
```

The page is now published when you push a version tag, such as `v0.1.0`.

## Optional: Let release branches publish the page

If you cut releases from release branches, such as `release/0.1`, add a rule for them too:

```sh
gh api -X POST repos/OWNER/REPO/environments/github-pages/deployment-branch-policies -f name='release/*' -f type=branch
```

With this rule, you can fix the page between releases: run the Pages workflow from the Actions tab and choose the release branch.

## Check the rules

```sh
gh api repos/OWNER/REPO/environments/github-pages/deployment-branch-policies --jq '.branch_policies[] | "\(.type) \(.name)"'
```

With both rules added, a new repo shows:

```text
branch main
tag v*
branch release/*
```
