# Publish the site on another host

> [!WARNING]
> **This is experimental.** We've tried how each host serves a site that Bartleby built, but not how it builds one from GitHub. [What we've tried](#what-weve-tried) has the details.

A project's site can be somewhere other than GitHub Pages. Cloudflare, Netlify, and Vercel can each build it from the project's GitHub repository. This guide moves into `docs/`, with the guides for people who use Bartleby, after we've tried it.

## Leave GitHub Pages

1. Save the site's new address, so the page's links and social preview use it:

   ```sh
   bartleby add site --site-url ADDRESS
   ```

   Replace `ADDRESS` with the full address, such as `https://lantern.example.com`. If Bartleby asks about `site/index.md`, pick No to keep yours.

2. Delete `.github/workflows/pages.yml`, or it runs each time you push a version tag. If you'll release from a release branch again, delete it there too. From then on, `bartleby add site` leaves it out.

3. If the project has a lockfile for its actions, remove the workflow from it:

   ```sh
   gh actions-lock
   ```

4. Commit the changes.

5. If the site was on GitHub Pages, open Pages in the repository's Settings. Remove the custom domain if there is one, then unpublish the site.

## Pick the version that people see

Hosts build a branch, not a tag. If the host builds main, the page's footer shows the next dev version. If it builds a release branch, it publishes your release candidates too.

Instead, keep a branch called `site`, and move it to each release:

```sh
git push --force origin 'VERSION_TAG^{commit}:refs/heads/site'
```

Replace `VERSION_TAG` with the release's tag, such as `v0.1.0`. The command needs `--force` because each minor version has its own release branch.

If the project has no release yet, use `main` in place of the tag. To publish a page fix between releases, use the release branch, such as `release/0.1`.

## Connect the host

Push the `site` branch first, so you can pick it. Then connect the GitHub repository in the host's dashboard, and use these settings:

| Setting | Value |
| --- | --- |
| Production branch | `site` |
| Build command | The command below |
| Output or publish directory | `_site` |
| Node | 24 or later |

```sh
npx --yes @codesue/bartleby@RANGE build site
```

Replace `RANGE` with the range of Bartleby versions to use, such as `^0.4.0`. `bartleby update` can't change it on the host, so change it yourself when you move to a newer minor version.

Each host needs something more.

### Cloudflare

Cloudflare suggests Workers for new sites. Add `wrangler.toml` to the project:

```toml
name = "PROJECT"
compatibility_date = "DATE"

[assets]
directory = "./_site"
not_found_handling = "404-page"
```

Replace `PROJECT` with the project's name in lowercase, and `DATE` with today's date, such as `2026-12-29`. Without `not_found_handling`, Workers doesn't show `404.html`. The file sets the directory, so there's no output directory to set in the dashboard.

If you already use Cloudflare Pages, it shows `404.html` on its own, and needs no `wrangler.toml`. Set the `NODE_VERSION` environment variable to `24`, because the default is older.

### Netlify

Set the `NODE_VERSION` environment variable to `24`. Netlify shows `404.html` on its own.

### Vercel

Add `vercel.json` to the project:

```json
{
  "trailingSlash": true
}
```

Without it, a docs page that someone opens with no slash at the end, such as `/docs/install`, loses its layout, and some of its links break. Vercel shows `404.html` on its own.

## Upload the site yourself

On any other host, switch to the release's tag and build the site:

```sh
git switch --detach VERSION_TAG
bartleby build site
```

Replace `VERSION_TAG` with the release's tag, such as `v0.1.0`. Then upload what's in `_site/`, and set `404.html` as the page for addresses that don't exist.

## What we've tried

In December 2026, we uploaded a sample site to Cloudflare Workers, Netlify, and Vercel from the command line, with the settings in this guide. On all three:

- The project page and the docs load, with all their files.
- An address that doesn't exist, such as `/docs/instal/`, shows the 404 page with its styles.
- A docs address with no slash at the end, such as `/docs/install`, goes to the one with a slash.

Without `not_found_handling`, Workers showed an empty page for an address that doesn't exist. Without `trailingSlash`, Vercel served `/docs/install` as it is, and the page couldn't find its layout.

We still need to:

- Connect a repository to each host, and build the `site` branch.
- Upload a site with `_site/_bartleby/` to each host. We tried them before the styles, fonts, and scripts moved there.
- Try Cloudflare Pages.
- Try a site with a path in its address, such as `https://example.com/lantern/`.

## Sources

We checked these pages in December 2026:

- **Cloudflare:** [static sites on Workers](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/), [build branches on Workers](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/), [serving pages on Pages](https://developers.cloudflare.com/pages/configuration/serving-pages/), and [the Pages build image](https://developers.cloudflare.com/pages/configuration/build-image/)
- **Netlify:** [custom 404 pages](https://docs.netlify.com/manage/routing/redirects/redirect-options/#custom-404-page-handling), [the Node version](https://docs.netlify.com/build/configure-builds/manage-dependencies/), and [production branches](https://docs.netlify.com/deploy/deploy-overview/)
- **Vercel:** [custom 404 pages](https://vercel.com/docs/routing/custom-404-pages), [trailing slashes](https://vercel.com/docs/project-configuration/vercel-json#trailingslash), and [production branches](https://vercel.com/docs/git#production-branch)
