# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon, and release routine, so it looks and sounds like mine from the first commit. I made it because I start a lot of projects and got tired of copying the same five files into each one.

## Install

It needs Node 24 or later.

```sh
npm install -g @codesue/bartleby
```

The [stability policy](docs/stability.md) says what stays the same from 1.0.

## Usage

```sh
bartleby new [path]                   # a new project folder: readme, changelog, github, and site
bartleby init                         # Bartleby, added to a project you already have
bartleby add styles                   # bartleby.css, fonts.css, and fonts/
bartleby add readme                   # README.md
bartleby add icon                     # favicon.svg, favicon.png, apple-touch-icon.png
bartleby add changelog                # CHANGELOG.md and RELEASING.md
bartleby add github                   # issue and pull request templates, dependabot.yml, publish.yml
bartleby add site                     # site/index.md and a GitHub Pages workflow
bartleby build site                   # the project page, from site/index.md into _site/
bartleby draft post <template>        # a blog post: note, build, essay, release, or farewell
bartleby draft microblog <template>   # a Mastodon and Bluesky post: note, release, or farewell
bartleby draft newsletter <template>  # a newsletter post: note, release, or farewell
bartleby release [version]            # a new version, a changelog entry, and release notes
bartleby retire                       # a retirement notice in the README, changelog, and page
bartleby check                        # problems to fix, and differences from Bartleby
bartleby update                       # the project, updated to the Bartleby you have
```

Each command asks for what you leave out and remembers your answers in `bartleby.toml`. Add `--help` to any command to see its options, or `--dry-run` to see what it would write.

## Contributing

I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.

## Copyright

Copyright © 2026 Suzen Fylke. All rights reserved.

This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change, or redistribute it.

The exception is anything Bartleby writes into your projects, such as `bartleby.css`: you can use, change, and share those files. The bundled fonts have their own licenses, in `assets/fonts/`.
