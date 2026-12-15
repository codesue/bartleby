# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `bartleby add styles` copies `bartleby.css` into a project, or into the folder named by `--out`.
- `--prefer-not` on every command that writes shows what it would write and writes nothing.
- `--force` replaces existing files without asking. Without it, Bartleby asks before replacing a file in a terminal, and skips the file outside one. The question says how many lines replacing the file would add and remove.
- The design tokens and base styles in `bartleby.css`, exported as `@codesue/bartleby/bartleby.css`.
