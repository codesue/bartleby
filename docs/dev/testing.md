# Testing

Bartleby's tests run with Vitest. Most of them run the CLI in a temporary directory and check what it printed and wrote, so they test what people see.

## Run the tests

Run the unit tests:

```sh
npm test
```

Run one file while you work on it:

```sh
npx vitest run test/commands/release.test.ts
```

Pack Bartleby and install it into an empty directory. This is slower, so it runs on its own:

```sh
npm run test:packed
```

### Run the browser tests

The browser tests open built pages in Chromium and WebKit, and run the scripts on them. They use [Playwright](https://playwright.dev/), and Vitest runs them like the other tests.

1. Download the browsers. Do this once, and again after an update to Playwright:

   ```sh
   npx playwright install --only-shell chromium webkit
   ```

   Playwright keeps them outside the project, and they take up about 500 MB.

2. Run the tests:

   ```sh
   npm run test:browser
   ```

   On a Mac, keep the display on while the tests run. While it's asleep, clicks in WebKit can land in the wrong place, and then the WebKit tests stop with an error. This is a bug in Playwright 1.65 and 1.66, and it's [fixed for a later release](https://github.com/microsoft/playwright/issues/44960).

## What the suite checks for you

### What affects every project

A few tests cover every command, template, or shipped file at once, so a new one gets the same checks without extra work:

- **`dry-run.test.ts`** runs each command with `--dry-run`, then for real. The dry run must change nothing, list exactly the files the real run writes, and leave out the next steps.
- **`inputs.test.ts`** runs commands outside a terminal with their values missing. The error must name every missing value at once, and suggest what the questions would offer.
- **`errors.test.ts`** checks that every error covers what happened, why, and what to do next.
- **`templates.test.ts`** renders every template with sample values. Each one must match its snapshot, and its Markdown must pass the Markdown rules.
- **`voice.test.ts`** checks the templates and every file in `src/messages/` for the words the voice guide bans, and for emoji.
- **`copy-buttons.browser.test.ts`** clicks the **Copy** button in a browser, and checks what it copies and that a long line scrolls clear of it.
- **`docs.browser.test.ts`** searches the docs in a browser, and checks that the contents open at the page you're on and close when the window gets wider.
- **`packed-install.test.ts`** compares the package with an exact list of files, so a missing template or a stray file fails it.

### Bartleby's website and README

The tests in `test/website/` check that Bartleby's page, docs, demo, and README match the code:

- **`page.test.ts`** fails when the list of commands or accents on Bartleby's page is missing one, or when a link in the page or its docs is broken.
- **`demo-data.test.ts`** fails when the demo no longer matches what `new` and `add icon` print and write. Run `npm run demo:record` to rerecord it.
- **`demo.browser.test.ts`** runs the demo in a browser, and compares what it prints with the recording. It also tries The look and the voice checker, and fails when the page is missing an element that `site/demo.js` looks up.
- **`docs-index.test.ts`** checks that every command named in `docs/index.md` exists. The page doesn't have to list every command.
- **`guide-links.test.ts`** fails when a link to a guide, in what Bartleby prints or writes, leads to a guide or section that doesn't exist. It also fails when the link goes to GitHub and the guide is on the docs site.
- **`readme.test.ts`** checks that the README's Usage block lists every command, with the arguments its help shows.
- **`samples.test.ts`** runs `draft`, `release`, `check`, and `retire`, and fails when a sample under Start to finish on Bartleby's page doesn't match what they print or write.
- **`settings.test.ts`** checks that the settings guide lists every setting, and every warning you can ignore.
- **`styles.test.ts`** checks that the styles guide lists every class, custom property, and data attribute in `bartleby.css`.

To run only these tests, without the one that needs a browser:

```sh
npm test -- test/website
```

## Write a test

`test/helpers.ts` has what most tests need. `cli()` runs Bartleby in a directory and returns its exit code and output, `tempDir()` makes a directory that's removed after the test, and `FakePrompter` answers questions from a script:

```ts
const cwd = await tempDir();
const prompter = new FakePrompter({ "--initial": "L", "--accent": "moss" });
const result = await cli(["add", "icon"], { cwd, prompter });
expect(result.code).toBe(0);
```

Without a prompter, `cli()` behaves as if it runs outside a terminal, so a missing value is an error. `FakePrompter` fails the test when a terminal would refuse its answer, such as a choice the question doesn't offer.

Keep tests few and specific:

- **Test what's specific to the command.** Don't repeat what the dry-run table and `plan.test.ts` already cover, such as asking before replacing a file. In a table of cases, use one case per rule.
- **Define only the tests that apply.** Write `if (...) it(...)` rather than `it.runIf()`, and never let a test return early as a pass. Skip a test only for a real platform limit, such as `sh` not existing on Windows.
- **A test must be able to fail where it runs.** CI runs in UTC, so a test about the local date sets `TZ` itself.
- **A test must not fail only because the version changed,** or because of your own git settings. The unit tests leave those out. If a test needs some, write them to a file, and set `GIT_CONFIG_GLOBAL` to its path.
- **Start with something simple.** Before you add a helper or a test tag, check whether a plain test works.

### Write a browser test

End the file's name in `.browser.test.ts`, so that `npm test` leaves it out. `inEachBrowser()`, in `test/browser.ts`, runs a test in both browsers and gives it `open()`, which opens a site you've built. A test fails if a script on the page throws an error, so you don't have to check for that.

- **Test what a script does, not how a page looks.** We don't compare screenshots, because a small change to a font or browser would fail them.
- **Wait with `expect.poll()`** for anything that a script changes after a click.
- **Check Safari and phones by hand too.** Playwright's WebKit isn't Safari. It misses some problems, such as the space that Safari's scroll bars take up, and it can't show an iPhone's keyboard.

## Snapshots

Snapshots live in `test/snapshots/`, one file per template, so a change to a template shows up as a readable diff. After you change a template on purpose, update its snapshot:

```sh
npm test -- -u
```

Then read the diff before you commit it.

## CI

CI runs on every push, on Ubuntu with Node 24, the oldest version that Bartleby supports:

- **Test** runs `npm run check` and `npm test`. It also runs them on Node 26, because a newer Node can change how Bartleby behaves.
- **Browser tests** downloads Chromium and WebKit, and runs `npm run test:browser`.
- **Packed install** runs `npm run test:packed` and saves the package file with the run. Then it installs that file and runs every command in scratch projects. When you add a command, add it to that step in `ci.yml`.
- **Project page** runs `npm run site`.
- **Release candidate** runs only on `release/*` branches. It checks that npm would publish exactly the package that Packed install tested.

To keep runs short, we don't run macOS, Windows, or any other version of Node in CI.
