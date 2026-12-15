# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `bartleby add styles` copies `bartleby.css` into a project, or into the folder named by `--out`.
- `bartleby add readme` writes `README.md` from a name, tagline and summary, with Install, Usage, Contributing and Copyright sections. In a terminal it asks for any value not passed as `--name`, `--tagline` or `--summary`.
- `.bartleby.toml` holds a project's settings. Commands save the answers they're given there, so you aren't asked twice, and say which settings they saved.
- `--prefer-not` on every command that writes shows what it would write and writes nothing.
- `--force` replaces existing files without asking. Without it, Bartleby asks before replacing a file in a terminal, and skips the file outside one. The question says how many lines replacing the file would add and remove.
- The design tokens and base styles in `bartleby.css`, exported as `@codesue/bartleby/bartleby.css`.
