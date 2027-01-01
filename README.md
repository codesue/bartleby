# Bartleby

A copy clerk for your projects.

Bartleby gives each of my projects the same styles, README, favicon, and release routine, so it looks and sounds like mine from the first commit. I made it because I was copying the same files from project to project and fixing each one by hand.

Bartleby also helps after the first commit. It starts the release notes and the posts, finds broken links and unfinished pages, and adds a notice when I retire a project.

You can try a demo on the [project page](https://codesue.github.io/bartleby/).

## Install

Bartleby needs Node 24 or later, and it assumes your project's code is hosted on GitHub. Install it from npm:

```sh
npm install -g @codesue/bartleby
```

Until 1.0, a new version can change how commands, settings, and files work. Before you update, check the [changelog](CHANGELOG.md) for what changed and what to do about it. For what won't change after 1.0, read the [stability policy](docs/stability.md).

## Usage

```sh
bartleby new [path]                   # start a project with a README, changelog, GitHub files, page, and docs
bartleby init                         # add Bartleby to a project you already have
bartleby add styles                   # add bartleby.css, fonts.css, fonts/, and copy-buttons.js
bartleby add readme                   # add README.md
bartleby add icon                     # add favicon.svg, favicon.png, and apple-touch-icon.png
bartleby add social-preview           # add social-preview.png, for a site that Bartleby doesn't build
bartleby add changelog                # add CHANGELOG.md and RELEASING.md
bartleby add github                   # add issue and pull request templates, SECURITY.md, dependabot.yml, and publish.yml
bartleby add site                     # add site/index.md and a GitHub Pages workflow
bartleby add docs                     # add docs/index.md, and a project page if you don't have one
bartleby build site                   # build the project page and docs into _site/
bartleby preview site                 # serve the site in _site/ locally
bartleby draft post <template>        # draft a blog post: note, build, essay, release, or farewell
bartleby draft microblog <template>   # draft a Mastodon and Bluesky post: note, release, or farewell
bartleby draft newsletter <template>  # draft a newsletter post: note, release, or farewell
bartleby release [version]            # set a version, update the changelog, and write release notes
bartleby retire                       # add a retirement notice to the README, changelog, and page
bartleby check                        # find problems to fix, and differences from Bartleby
bartleby update                       # update the project to the Bartleby you have
```

Each command asks for what you leave out and remembers your answers in `bartleby.toml`. Add `--help` to any command to see its options, or `--dry-run` to see what it would write.

When you run `bartleby check`, fix the problems it finds. Keep any difference you meant, such as a section you added to `RELEASING.md`. If you don't want to see a difference again, [ignore it](docs/settings.md#ignore-a-warning). Only a problem makes `check` exit with 1.

A new project has no license unless you choose one with `--license MIT` or `--license Apache-2.0`. Without a license, its README has a note that the code is only there to read, and that you don't accept pull requests.

To learn more, read these guides:

- [Write your project page](docs/project-page.md), to show people what you made.
- [Set up GitHub Pages with the gh CLI](docs/github-pages.md), to publish your project page.
- [Add a docs site](docs/docs-site.md), to publish your docs next to your project page.
- [Make your project public](docs/going-public.md), to check the code and its history before you share them.
- [Write about your project](docs/writing.md), to draft posts and newsletters as you build.
- [Release a new version](docs/releasing.md), to go from a list of changes to a published release.
- [Set up publishing to npm and PyPI](docs/publishing.md), to publish a release when you push its tag.
- [Lock the actions in your workflows](docs/locking-actions.md), to run the same code every time.
- [Keep a project up to date](docs/maintaining.md), to find problems and move to a new version of Bartleby.
- [Retire a project](docs/retiring.md), to let people know when you stop working on it.
- [Settings in bartleby.toml](docs/settings.md), to look up a setting or change one.
- [Styles in bartleby.css](docs/styles.md), to look up a class or custom property.
- [How Bartleby works](docs/dev/architecture.md), if you'd like to read the code.

## Contributing

I'm not accepting pull requests for this project. If you've found a bug or have an idea, please open an issue instead.

## License

Bartleby is released under the [MIT License](LICENSE).

You can use, change, and share the files Bartleby writes into your projects, such as `bartleby.css`, without including that license. The bundled fonts have their own licenses, in `assets/fonts/`.
