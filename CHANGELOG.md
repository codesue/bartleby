# Changelog

All notable changes to Bartleby are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

### Added

- `bartleby add styles` copies `bartleby.css` into a project, or into the folder named by `--out`.
- `bartleby add readme` writes `README.md` from a name, tagline and summary, with Install, Usage, Contributing and Copyright sections. In a terminal it asks for any value not passed as `--name`, `--tagline` or `--summary`.
- `bartleby add icon` writes a project's favicons: its initial, as a capital, in Charter Regular on a rounded square of its accent color, as `favicon.svg`, a 32px `favicon.png` and a 180px `apple-touch-icon.png`. The letter is drawn as a path, so the icon looks the same everywhere and needs no installed fonts. It writes to `public/` if the project has one, `icons/` otherwise, or the folder named by `--out`, and warns when the letter's contrast with a custom color is below 4.5:1.
- Bartleby's own favicon, a B on blue, in `icons/`.
- The free Bitstream Charter font, bundled with its license so the icon can be drawn anywhere.
- `.bartleby.toml` holds a project's settings. Commands save the answers they're given there, so you aren't asked twice, and say which settings they saved.
- `--prefer-not` on every command that writes shows what it would write and writes nothing.
- `--force` replaces existing files without asking. Without it, Bartleby asks before replacing a file in a terminal, and skips the file outside one. The question says how many lines replacing the file would add and remove.
- The design tokens and base styles in `bartleby.css`, exported as `@codesue/bartleby/bartleby.css`.
