# Bartleby

I start a lot of projects, and every one begins the same way. I copy the README from the last one, fix the name in six places, and dig up the stylesheet. Then I export a favicon at three sizes and paste in the same note about pull requests. Scaffold a project myself? I would prefer not to.

So Bartleby does it for me. One command gives a new project the same README, GitHub templates, and project page as the others, in its own accent color. From the first commit, it looks and sounds like something I made, and it still looks like itself.

<p class="aside muted">The demo below is a simulation.</p>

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

<div class="cl"><pre><code id="npmline">npm install -g @codesue/bartleby</code></pre><button type="button" id="copynpm">Copy</button></div>
<ul class="cmds" id="cmds"></ul>
<p class="small muted install-note">Every command that writes can do a dry run with <code>--dry-run</code>. The commands that add files leave identical ones alone and ask before replacing one you've edited. No command deletes a file.</p>

<!-- When the first post about Bartleby is live, remove the comment marks around this section. List every post, newest first. -->

<!--
## Writing

I write about building Bartleby on my blog, codesue.com.

<ul class="writing">
<li><a href="POST_URL">POST_TITLE</a></li>
</ul>
-->
