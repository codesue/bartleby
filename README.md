# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon, and release routine, so it looks and sounds like mine from the first commit. I made it because I start a lot of projects and got tired of copying the same five files into each one.

## Install

It needs Node 24 or later.

```sh
npm install -g @codesue/bartleby
```

## Usage

```sh
bartleby new [path]                   # a new project folder: readme, changelog, github, and site
bartleby add styles                   # bartleby.css, fonts.css, and fonts/
bartleby add readme                   # README.md
bartleby add icon                     # favicon.svg, favicon.png, apple-touch-icon.png
bartleby add changelog                # CHANGELOG.md and RELEASING.md
bartleby add github                   # issue and pull request templates, dependabot.yml
bartleby add site                     # site/index.md and a GitHub Pages workflow
bartleby build site                   # the project page, from site/index.md into _site/
bartleby draft post <template>        # a blog post: note, build, essay, or release
bartleby draft microblog <template>   # a Mastodon and Bluesky post: note or release
bartleby draft newsletter <template>  # a newsletter post: note or release
bartleby release [version]            # a new version, a changelog entry, and release notes
```

In a terminal, each command asks for anything you leave out, saves your answers in `.bartleby.toml`, and asks before replacing a file. Add `--no-input` to turn the questions off, `--prefer-not` to see what it would write without writing anything, or `--help` to see its options and examples.

`build site` turns `site/index.md` into `_site/index.html`, with the styles, fonts, and favicons the page needs. It never asks questions, so the Pages workflow can run it, and it replaces what's in `_site/` without asking, since nobody edits that folder. The workflow publishes the page when you push a version tag. Before its first run, set Source to GitHub Actions in the repo's Settings, under Pages, and under Environments, add a deployment tag rule for `v*` to github-pages.

Each draft takes a template, as in `bartleby draft post note`, and `bartleby draft post --help` lists them. `draft post` writes to `dead-letter-office/` unless you pass `--out`, such as `--out ~/code/blog/src/content/posts`. The post has `draft: true` in its front matter, so it stays off your site until you change that.

`release` sets the version in `package.json`, `pyproject.toml`, or `.bartleby.toml`, moves what's under Unreleased in `CHANGELOG.md` under it, and writes release notes to `dead-letter-office/`. A release candidate, such as `0.1.0-rc.0`, gets release notes and leaves Unreleased in place, and a dev version only changes the version. `release` then prints the git, GitHub, and publish commands to run, and never runs them. When a workflow in `.github/workflows/` publishes the release, `release` says so, and still prints the commands that publish by hand. `RELEASING.md` has the whole checklist. To write about a release, run `draft post release`, `draft microblog release`, or `draft newsletter release` with `--release-version 0.1.0`. Those drafts go in `dead-letter-office/0.1.0/`, beside the release notes.

A new project has no license, and its README says so. Pass `--license MIT` or `--license Apache-2.0` to `bartleby new` to add one.

Bartleby keeps drafts in `dead-letter-office/`, so `bartleby new` and `bartleby draft post` add that folder to the project's `.gitignore`. To ignore it in every project instead, add it to your global gitignore. On macOS and Linux, with git's default settings:

```sh
mkdir -p ~/.config/git && echo 'dead-letter-office/' >> ~/.config/git/ignore
```

If your global gitignore is somewhere else, `bartleby new` prints the command for it.

## Contributing

I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.

## Copyright

Copyright © 2026 Suzen Fylke. All rights reserved.

This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change, or redistribute it.
