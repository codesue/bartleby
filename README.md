# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon and release routine, so it looks and sounds like mine from the first commit. I made it because I start a lot of projects and got tired of copying the same five files into each one.

Bartleby is in development. For now it adds the shared styles and a README; commands for favicons, new projects, blog posts and releases come next.

## Install

Bartleby isn't on npm yet. It needs Node 24 or later. From a clone of this repo, build it and install the `bartleby` command:

```sh
npm install
npm run build
npm install -g .
```

## Usage

```sh
bartleby add styles --prefer-not
```

This shows what Bartleby would write, without writing anything: here, `bartleby.css` in the current folder. Run it again without `--prefer-not` to write the file. If a file already exists, Bartleby asks before replacing it, or skips it outside a terminal unless you pass `--force`.

### Add the styles somewhere else

```sh
bartleby add styles --out public
```

`bartleby.css` holds the design tokens and base styles: paper and ink colors, five accents, type, spacing and the byline. Pick an accent with `<html data-accent="moss">`. The choices are blue, coral, moss, teal and plum.

### Add a README

```sh
bartleby add readme
```

This asks for the project's name, its tagline and a two- or three-sentence summary, then writes `README.md` with sections for you to fill in. It saves your answers in `.bartleby.toml`, so running it again asks nothing. To skip the questions, pass `--name`, `--tagline` and `--summary`.

## Contributing

I'm not accepting pull requests for this project. It intentionally has no license, so I can't take in outside code. If you've found a bug or have an idea, please open an issue instead.

## Copyright

Copyright © 2026 Suzen Fylke. All rights reserved.

This project intentionally does not have a license. The code is public so you can read it, but I haven't given permission to copy, change or redistribute it.
