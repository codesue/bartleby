# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon and release routine, so it looks and sounds like mine from the first commit. I made it because I start a lot of projects and got tired of copying the same five files into each one.

Bartleby is in development. For now it makes new projects and adds the shared styles, a README, a favicon, a changelog and GitHub templates; commands for blog posts and releases come next.

## Install

Bartleby isn't on npm yet. It needs Node 24 or later. From a clone of this repo, build it and install the `bartleby` command:

```sh
npm install
npm run build
npm install -g .
```

## Usage

```sh
bartleby new [path]          # a new project folder with every part below
bartleby add styles          # bartleby.css
bartleby add readme          # README.md
bartleby add icon [initial]  # favicon.svg, favicon.png, apple-touch-icon.png
bartleby add changelog       # CHANGELOG.md
bartleby add github          # issue and pull request templates, dependabot.yml
bartleby add site            # site/index.md and a GitHub Pages workflow
bartleby build site          # the project page, from site/index.md into _site/
bartleby draft post [title]  # a blog post draft in dead-letter-office/
```

In a terminal, each command asks for anything you leave out, saves your answers in `.bartleby.toml`, and asks before replacing a file. Add `--prefer-not` to see what it would write without writing anything, or `--help` to see its options.

`build site` turns `site/index.md` into `_site/index.html`, with the styles, fonts and favicons the page needs. It never asks questions, so the Pages workflow can run it, and it replaces what's in `_site/` without asking, since nobody edits that folder. The workflow publishes the page when you push a version tag. Before its first run, set Source to GitHub Actions in the repo's Settings, under Pages.

`draft post` writes to `dead-letter-office/` unless you pass `--out`, such as `--out ~/code/blog/src/content/posts`. The post has `draft: true` in its front matter, so it stays off your site until you change that.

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

This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change or redistribute it.
