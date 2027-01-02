# Set up GitHub Pages with the gh CLI

A project made with Bartleby has a workflow that publishes its page with GitHub Pages. Before the page is first published, the repository needs two settings. `bartleby add site` prints how to change them in the repository's **Settings**. So does `bartleby add docs`, when it adds the project page. This guide does the same from the command line.

You need:

- The [gh CLI](https://cli.github.com/), signed in to an account that's an admin of the repository.
- The project's repository on GitHub. If it doesn't have one yet, [create it](#create-the-repository) first. A private repository needs a paid plan, such as GitHub Pro, and its page is still public.

In each command, replace `OWNER` with your GitHub username or organization, and `REPO` with the repository's name.

## Create the repository

If the project is on GitHub already, skip this step. If it isn't, commit your work, then run this command in the project's directory:

```sh
gh repo create OWNER/REPO --private --source . --push
```

To make the repository public, use `--public` instead of `--private`. `bartleby init` and `bartleby add site` print this command for your project, and one that sets the repository's description, website, and topics. So does `bartleby add docs`, when it adds the project page.

Before you make a repository public, check its code and history. [Make your repository public](going-public.md) covers what to look for, and what to turn on afterward.

## Set the source to GitHub Actions

Run this command:

```sh
gh api -X POST repos/OWNER/REPO/pages -f build_type=workflow
```

This command turns on GitHub Pages and creates the `github-pages` environment, which decides what can publish the page. At first, only `main` can.

If the command prints that GitHub Pages is already enabled, change the source instead:

```sh
gh api -X PUT repos/OWNER/REPO/pages -f build_type=workflow
```

## Publish the page from main

```sh
gh workflow run pages.yml --ref main
```

If your project has no releases, run this command each time you want to update the page, and skip to [Use your own domain](#optional-use-your-own-domain). Otherwise, let your releases publish it.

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

With this rule, you can fix the page between releases: run the Pages workflow from the **Actions** tab and choose the release branch.

## Check the rules

```sh
gh api repos/OWNER/REPO/environments/github-pages/deployment-branch-policies --jq '.branch_policies[] | "\(.type) \(.name)"'
```

With both rules added, a new repository shows:

```text
branch main
tag v*
branch release/*
```

## Optional: Use your own domain

If you've set a custom domain for your user or organization site, such as `example.com`, GitHub uses it for your projects too. The project's site is at `https://example.com/REPO/`, so skip to step 4.

To give the project a domain of its own:

1. Set the domain on GitHub before you change its DNS records. Otherwise, someone else could publish a site on it.

   ```sh
   gh api -X PUT repos/OWNER/REPO/pages -f cname=DOMAIN
   ```

   Replace `DOMAIN` with the domain, such as `lantern.example.com`. You don't need a `CNAME` file, because a workflow publishes the site.

2. Where you manage the domain's DNS records, point it at GitHub. For a subdomain, add a `CNAME` record that leads to `OWNER.github.io`. For a domain such as `example.com`, see [GitHub's guide to custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

3. After GitHub has a certificate for the domain, which can take a while, require HTTPS:

   ```sh
   gh api -X PUT repos/OWNER/REPO/pages -F https_enforced=true
   ```

4. Save the new address, so the page's links and social preview use it:

   ```sh
   bartleby add site --site-url ADDRESS
   ```

   Replace `ADDRESS` with the full address, such as `https://lantern.example.com`. If Bartleby asks about `site/index.md`, pick **No** to keep yours. Commit the change. The page uses the new address the next time you publish it.

## Optional: Lock the workflow's actions

To keep the actions in the workflow from changing between releases, [lock them](locking-actions.md).
