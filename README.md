# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon and release routine, so it looks and sounds like mine from the first commit. I made it because I start a lot of projects and got tired of copying the same five files into each one.

Bartleby is in development. For now it adds the shared styles, a README and a favicon; commands for new projects, blog posts and releases come next.

## Install

Bartleby isn't on npm yet. It needs Node 24 or later. From a clone of this repo, build it and install the `bartleby` command:

```sh
npm install
npm run build
npm install -g .
```

## Usage

```sh
bartleby add styles          # bartleby.css
bartleby add readme          # README.md
bartleby add icon [initial]  # favicon.svg, favicon.png, apple-touch-icon.png
```

In a terminal, each command asks for anything you leave out, saves your answers in `.bartleby.toml`, and asks before replacing a file. Add `--prefer-not` to see what it would write without writing anything, or `--help` to see its options.

## Contributing

I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.

## Copyright

Copyright © 2026 Suzen Fylke. All rights reserved.

This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change or redistribute it.
