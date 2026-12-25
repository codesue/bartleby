# Bartleby

All my projects need the same few files: a README, a changelog, issue templates, and a favicon. I used to copy them from the last project and fix each one by hand. Given the choice, I would prefer not to.

Bartleby does the copying now. One command gives each project the same files, type, and voice, plus its own accent color. The projects look related, but each one still looks like itself.

## Try it

Give a project a name and an accent, then run the command. The terminal shows what Bartleby would say, and the files it writes show up underneath. Run `add icon` twice, with a different accent the second time, to see how it asks before replacing anything.

<link rel="stylesheet" href="demo.css">
<script src="demo-data.js" defer></script>
<script src="demo.js" defer></script>

<!-- npm run site replaces each data-widget line with the file of that name in scripts/widgets/. -->

<div class="wide" data-widget="demo"></div>

## The look

Every project gets the same paper-and-ink base, the same three typefaces, and a byline at the bottom of the site. Only the accent and the icon's letter change.

<div class="wide" data-widget="look"></div>

## The voice

The templates are written the way I'd explain something to a colleague: say what it does, then be exact. Here are a few before-and-afters from the voice guide.

<div class="pairs" id="pairs"></div>

<div data-widget="voice-check"></div>

## Install

Install it from npm. It needs Node 24 or later.

<div class="cl"><pre tabindex="0"><code id="npmline">npm install -g @codesue/bartleby</code></pre><button type="button" id="copynpm">Copy</button></div>
<ul class="cmds" id="cmds"></ul>
<p class="small muted install-note">Add <code>--dry-run</code> to any command that writes files to see what it would write. The commands that add files leave identical ones alone and ask before replacing one you've edited. No command deletes a file.</p>

<!-- When the first post about Bartleby is live, remove the comment marks around this section. List every post, newest first. -->

<!--
## Writing

I write about building Bartleby on my blog, codesue.com.

<ul class="writing">
<li><a href="POST_URL">POST_TITLE</a></li>
</ul>
-->
