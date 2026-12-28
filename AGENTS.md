# Notes for coding agents

Bartleby is a Node CLI, published as `@codesue/bartleby`, that gives Suzen Fylke's projects the same styles, README, favicon, and release routine. Start with [docs/dev/README.md](docs/dev/README.md). It has the setup, the checks to run, and the ground rules, and it links to the other guides.

## Before you show a change

Run the checks and the unit tests:

```sh
npm run check
npm test
```

Run the extra checks that [docs/dev/README.md](docs/dev/README.md) lists for changes to the package, the page, or the demo. Keep these in step with the code in the same change:

- the README's Usage block, when a command or its arguments change
- `site/demo-data.js`, through `npm run demo:record`, when `new` or `add icon` print or write something new
- a line under Unreleased in `CHANGELOG.md`, for a change people will notice
- the guides in `docs/dev/`, when they no longer match

## How we work

- **Don't commit, amend, reset, push, or tag unless you're asked to, for that change.** A go-ahead to build isn't a go-ahead to commit. When the work is ready, stop and show the diff.
- **Wait for a go-ahead before you build a proposal.** An answer to a question isn't one.
- **Write a one-line Conventional Commits subject,** such as `fix: keep comments in bartleby.toml`, with no body and no trailers such as Co-Authored-By.
- **Keep history linear.** Changes land on main first and are cherry-picked onto `release/<major>.<minor>`. [RELEASING.md](RELEASING.md) has the steps.
- **Never publish.** Publishing to npm needs Suzen's approval and two-factor check. Hand over the commands instead.
- **Never install a development build globally.** Try it from `dist/` or in a scratch directory.
- **Ask before you change a ground rule.** Each one in [docs/dev/README.md](docs/dev/README.md) was decided on purpose.
- **Prefer plain code.** Write plain `if` and `return` rather than clever one-liners. Clarity beats cleverness.
