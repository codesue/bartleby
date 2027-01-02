# Voice guide

Bartleby projects sound like a knowledgeable colleague: plain, specific, and warm, with one wry line where it doesn't get in the way. Every template and every message Bartleby prints follows this guide.

For anything this guide doesn't cover, follow the [Google developer documentation style guide](https://developers.google.com/style).

## Tone rules

- **Open with what the project does, then give the details.** Use the first sentence of a README, post, or release to tell a newcomer what the project or new feature does, in plain words. Then get specific, with commands, file names, and numbers.
- **Speak as a person.** "I" for yourself, "you" for the reader. In docs about how the project is run, such as `RELEASING.md`, "we" states its policy, as in "We cut releases from a release branch", even when one person runs it.
- **Plain words.** No idioms, slang, clichés, or jargon.
- **Evidence over adjectives.** A command, a number, or a screenshot beats "powerful" or "fast".
- **One wry line per page, at most.** Never in errors, warnings, or anything someone reads while stuck, and never in the tool's own output. "I would prefer not to" suits a blog post about Bartleby, not its CLI. The name Bartleby already carries the joke, so flags, directories, and messages stay plain.
- **Errors cover what, why, and what next.** Name the file or value, the cause, and the fix.
- **Short and active.** Sentences under 25 words, active voice, sentence-case headings, no emoji.
- **Serial comma.** A list of three or more gets a comma before "and" or "or": "the name, tagline, and summary".

## Words to avoid

blazingly, seamless, powerful, supercharge, revolutionary, simply, just, easy, leverage, robust.

## Before and after

| Surface        | Before                                                                             | After                                                                                                                                         |
| -------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| README tagline | 🚀 Bartleby is a blazingly fast, powerful toolkit that supercharges your workflow! | A copy clerk for your projects.                                                                                                               |
| Install docs   | Simply run the following command to get started:                                   | Install it from npm: `npm install -g @codesue/bartleby`                                                                                       |
| CLI error      | Error: invalid config                                                              | Could not read bartleby.toml: line 4 isn't valid TOML (unfinished string). Fix line 4 of bartleby.toml, then run `bartleby build site` again. |
| Dry run        | Running in dry-run mode.                                                           | Would write README.md (new)                                                                                                                   |
| Release notes  | Various bug fixes and improvements.                                                | Templates now include a `CHANGELOG.md`. `--dry-run` prints each path once. Before, it printed each one twice.                                 |
| Renamed flag   | Users are advised that the `--folder` option has been deprecated.                  | `--folder` is now `--directory`. It takes the same path as before.                                                                            |
| Blog intro     | In today's fast-paced world, developers need better tools.                         | Every new project needed the same five files, so I wrote a command that makes them.                                                           |
