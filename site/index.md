# Bartleby

All my projects need the same few files: a README, a changelog, issue templates, and a project page. I used to copy them from the last project and fix each one by hand. Given the choice, I would prefer not to.

Bartleby does the copying now. One command gives each project the same files, type, and voice, plus its own accent color. The projects look related, but each one still looks like itself.

Bartleby helps with the writing, too. It starts the release notes, the blog posts, and, eventually, the farewell message. I finish them in my own words.

## Try it

Make up a project, pick an accent, and run `init`. You'll see what Bartleby prints, and you can open every file it writes. Then run `add icon` twice, with a different accent each time. Bartleby won't replace your first icon without asking.

<link rel="stylesheet" href="demo.css">
<script src="demo-data.js" defer></script>
<script src="demo.js" defer></script>

<figure class="wide-figure" id="demo">
  <div class="frame">
    <form id="flags" class="ctrl" autocomplete="off">
      <fieldset class="tabs">
        <legend class="visually-hidden">Command</legend>
        <label><input type="radio" name="cmd" value="init" checked>init</label>
        <label><input type="radio" name="cmd" value="icon">add icon</label>
      </fieldset>
      <div class="fields">
        <div class="f">
          <label for="f-name">Name</label>
          <input type="text" id="f-name" value="lantern" spellcheck="false">
        </div>
        <div class="f">
          <label for="f-initial">Initial</label>
          <input type="text" id="f-initial" maxlength="2" placeholder="L">
        </div>
        <div class="f full">
          <label for="f-tagline">Tagline</label>
          <input type="text" id="f-tagline" value="A quiet reader for your RSS feeds.">
        </div>
      </div>
      <div>
        <div class="acchead">
          <span class="small muted" id="acc-l">Accent</span>
          <span class="small muted" id="acc-name"></span>
        </div>
        <div class="accrow accrow-space" role="radiogroup" aria-labelledby="acc-l" id="swatches"></div>
        <input type="text" id="f-hex" value="#e0b84c" spellcheck="false" aria-label="Custom hex color" hidden>
      </div>
      <div class="opts">
        <label class="ck"><input type="checkbox" id="f-dry"><span>Dry run (<code>--dry-run</code>)</span></label>
        <label class="ck"><input type="checkbox" id="f-license">Add an MIT license</label>
      </div>
      <div class="go">
        <button type="submit" class="button-primary" id="run">Run it</button>
        <button type="button" class="quiet" id="copycmd" aria-label="Copy command">Copy</button>
        <button type="button" class="quiet" id="clear">Start over</button>
      </div>
    </form>
    <section class="term" aria-label="Terminal">
      <pre tabindex="0" id="out" aria-live="polite"></pre>
      <div class="ask" id="ask" hidden>
        <span id="askq"></span>
        <button type="button" class="yes" id="yes">Replace</button>
        <button type="button" id="no">Keep mine</button>
      </div>
    </section>
    <section class="files" id="files" aria-label="Files written"></section>
  </div>
  <figcaption>This demo is a simulation. The projects are made up, and nothing leaves this page.</figcaption>
</figure>

## Start to finish

The demo shows a project's first day. A project in public needs more writing after that: blog posts, release notes, and, if you retire it, a farewell. Bartleby writes the files and prints the commands, but it never commits, publishes, or posts anything. Here's how Bartleby helps at each stage, for an RSS reader called Lantern.

### Write about it as you build

`bartleby draft` starts a blog post, a newsletter, or a short post for Mastodon and Bluesky. Each draft has notes on what to write and how long to make it. The words are yours.

<p class="sample-file">.bartleby/drafts/why-lantern-has-no-unread-count.md</p>

<pre class="sample" tabindex="0">---
title: "Why Lantern has no unread count"
date: 2026-12-31
description: "A reader that doesn't nag."
tags: ["rss","design"]
draft: true
---

<span class="muted">&lt;!--
A note: one idea, 150 to 400 words, no headings.
Show it with a small example: a command, a snippet, or a number.
Then say why it matters, or how you ran into it. Stop there.
--&gt;</span></pre>

### Release it

As you work, list each change in `CHANGELOG.md`. When you're ready, run `bartleby release`. Bartleby sets the version, moves those changes into their own section, and writes the release notes from them. Then it prints the commands to commit, tag, and push the release, in order.

<pre class="sample" tabindex="0"><span class="prompt">$ bartleby release 0.2.0</span>
Updated bartleby.toml (sets version to 0.2.0)
Updated CHANGELOG.md (moves Unreleased under 0.2.0)
Wrote .bartleby/drafts/0.2.0/release-notes.md
Wrote .bartleby/next-steps/0.2.0.md

Next, check .bartleby/drafts/0.2.0/release-notes.md, then run:
  git switch -c release/0.2
  git add bartleby.toml CHANGELOG.md
  git commit -m "chore: release 0.2.0"
  git tag -a v0.2.0 -m "chore: release 0.2.0"
  git push -u --follow-tags origin release/0.2</pre>

### Come back to it

Some projects wait months for their next change. When you return to one, run `bartleby check`. It reads the project's files and lists problems, such as broken links, and any sections that are still empty. If you've installed a newer Bartleby since you last worked on the project, `bartleby update` brings shared files, such as the issue templates, up to date. It asks before it replaces a file you've edited.

<pre class="sample" tabindex="0"><span class="prompt">$ bartleby check</span>
Found 1 problem:
  site/index.md links to ../docs/feeds.md on line 19, and there's no such file.
    Fix the link or add the file.

Still to write:
  docs/index.md has nothing under Try it.</pre>

### Say when you're done

Some projects end. `bartleby retire` puts a notice in the README, the changelog, and the project page, so people know you chose to stop working on the project. There's a farewell post to start from, too.

<div class="sample-page">
<p class="title">Lantern</p>
<p class="muted">A quiet reader for your RSS feeds.</p>
<p class="notice"><strong>Retired.</strong> I stopped working on Lantern on March 2, 2028. You can still use 0.2.0, the final release, but I won't fix bugs or publish updates. The repository is read-only.</p>
</div>

## The look

Every project gets the same paper-and-ink base, the same three typefaces, and a byline at the bottom of the site. Only the accent and the icon's letter change.

<figure class="wide-figure" id="look">
  <div class="panel" id="look-panel">
    <div class="top">
      <p class="lbl">Base</p>
      <fieldset class="mode" id="look-mode">
        <legend class="visually-hidden">Theme</legend>
        <button type="button" aria-pressed="false" data-m="day">Day</button>
        <button type="button" aria-pressed="false" data-m="night">Night</button>
      </fieldset>
    </div>
    <div class="row" id="look-base"></div>
    <p class="lbl">Accents</p>
    <div class="row" id="look-acc"></div>
    <p class="lbl">Type</p>
    <div class="type">
      <div><span class="type-display">Charter</span><small>Headings</small></div>
      <div><span class="type-body">Hanken Grotesk</span><small>Body text</small></div>
      <div><span class="type-mono">IBM Plex Mono</span><small>Code</small></div>
    </div>
  </div>
  <figcaption>Switch between day and night to see each theme.</figcaption>
</figure>

## The voice

The templates read like a colleague explaining something. They open with what the project does, in plain words, then they give the details. Here are a few before-and-afters from the voice guide.

<div class="pairs" id="pairs"></div>

<div class="vc">
  <label for="vc-in">Try some text of your own. This is similar to the check Bartleby's tests run on its templates.</label>
  <textarea id="vc-in" spellcheck="false"></textarea>
  <div class="row">
    <span class="muted">Or load</span>
    <button type="button" data-ex="0">a hyped tagline</button>
    <button type="button" data-ex="1">a plain intro</button>
  </div>
  <section class="hl" id="vc-hl" aria-label="Your text, with problems highlighted"></section>
  <div id="vc-out" aria-live="polite"></div>
</div>

## Install

Bartleby can do your copying, too. Install it from npm. It needs Node 24 or later.

```sh
npm install -g @codesue/bartleby
```

<ul class="cmds" id="cmds"></ul>
<p class="small muted install-note">Add <code>--dry-run</code> to any command that writes files to see what it would write. The commands that add files leave identical files alone and ask before replacing a file you've edited. No command deletes a file.</p>
<p class="small muted">Until 1.0, a new version can change how commands work, so read the <a href="https://github.com/codesue/bartleby/blob/main/CHANGELOG.md">changelog</a> before you update.</p>

## Docs

- [Getting started](../docs/index.md): Start a project, then find the command for whatever it needs next.
- [Project page](../docs/project-page.md): Write your page and add a demo.
- [Releases](../docs/releasing.md): Release a new version and announce it.
- [Settings](../docs/settings.md): Look up or change a setting in `bartleby.toml`.
- [Styles](../docs/styles.md): Look up a color or a class in `bartleby.css`.
- [Docs site](../docs/docs-site.md): Add documentation to your project site.
- [Publishing](../docs/publishing.md): Release to npm or PyPI when you push a tag.

<!-- When the first post about Bartleby is live, remove the comment marks around this section. List every post, newest first. -->

<!--
## Writing

I write about Bartleby as I build it.

- [POST_TITLE](POST_URL)
-->
