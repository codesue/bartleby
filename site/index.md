# Bartleby

I start a lot of projects, and every one begins the same way. I copy the README from the last one, fix the name in six places, and dig up the stylesheet. Then I export a favicon at three sizes and paste in the same note about pull requests. Scaffold a project myself? I would prefer not to.

So Bartleby does it for me. One command gives a new project the same README, GitHub templates, and project page as the others, in its own accent color. From the first commit, it looks and sounds like something I made, and it still looks like itself.

<p class="aside muted">The demo below is a simulation.</p>

## Try it

Give a project a name and an accent, then run the command. The terminal shows what Bartleby would say, and the files it writes show up underneath. Run `add icon` twice, with a different accent the second time, to see how it asks before replacing anything.

<link rel="stylesheet" href="demo.css">
<script src="demo-data.js" defer></script>
<script src="demo.js" defer></script>

<figure class="wide" id="demo">
<div class="frame">
<form id="flags" class="ctrl" autocomplete="off">
<fieldset class="tabs">
<legend class="visually-hidden">Command</legend>
<label><input type="radio" name="cmd" value="new" checked>new</label>
<label><input type="radio" name="cmd" value="icon">add icon</label>
</fieldset>
<div class="fields">
<div class="f"><label for="f-name">Name</label><input type="text" id="f-name" value="lantern" spellcheck="false"></div>
<div class="f"><label for="f-initial">Initial</label><input type="text" id="f-initial" maxlength="2" placeholder="L"></div>
<div class="f full"><label for="f-tagline">Tagline</label><input type="text" id="f-tagline" value="A quiet reader for your RSS feeds."></div>
</div>
<div>
<div class="acchead"><span class="small muted" id="acc-l">Accent</span><span class="small muted" id="acc-name"></span></div>
<div class="accrow accrow-space" role="radiogroup" aria-labelledby="acc-l" id="swatches"></div>
<input type="text" id="f-hex" value="#e0b84c" spellcheck="false" aria-label="Custom hex color" hidden>
</div>
<div class="opts">
<label class="ck"><input type="checkbox" id="f-dry"><span>Dry run (<code>--dry-run</code>)</span></label>
<label class="ck"><input type="checkbox" id="f-license">Add an MIT license</label>
</div>
<div class="go"><button type="submit" class="button-primary" id="run">Run it</button><button type="button" class="quiet" id="copycmd" aria-label="Copy command">Copy</button><button type="button" class="quiet" id="clear">Start over</button></div>
</form>
<section class="term" aria-label="Terminal">
<pre id="out" aria-live="polite"></pre>
<div class="ask" id="ask" hidden><span id="askq"></span><button type="button" class="yes" id="yes">Replace</button><button type="button" id="no">Keep mine</button></div>
</section>
<section class="files" id="files" aria-label="Files written"></section>
</div>
<figcaption>The projects here are made up. Nothing leaves this page.</figcaption>
</figure>

## The look

Every project gets the same paper-and-ink base, the same three typefaces, and a byline at the bottom of the site. Only the accent and the icon's letter change.

<figure class="wide" id="look">
<div class="panel" id="look-panel">
<div class="top"><p class="lbl">Base</p><div class="mode" id="look-mode" role="group" aria-label="Theme"><button type="button" aria-pressed="true" data-m="day">Day</button><button type="button" aria-pressed="false" data-m="night">Night</button></div></div>
<div class="row" id="look-base"></div>
<p class="lbl">Accents</p>
<div class="row" id="look-acc"></div>
<p class="lbl">Type</p>
<div class="type">
<div><span class="type-display">Charter</span><small>Headings, for warmth</small></div>
<div><span class="type-body">Hanken Grotesk</span><small>Reading, kept plain and calm</small></div>
<div><span class="type-mono">IBM Plex Mono</span><small>Code and commands</small></div>
</div>
</div>
<figcaption>Switch to night to see the dark theme.</figcaption>
</figure>

## The voice

The templates are written the way I'd explain something to a colleague: say what it does, then be exact. Here are a few before-and-afters from the voice guide.

<div class="pairs" id="pairs"></div>
<div class="vc">
<label for="vc-in">Try some text of your own. This is similar to the check Bartleby's tests run on its templates.</label>
<textarea id="vc-in" spellcheck="false"></textarea>
<div class="row"><span class="muted">Or load</span><button type="button" data-ex="0">a hyped tagline</button><button type="button" data-ex="1">a plain intro</button></div>
<section class="hl" id="vc-hl" aria-label="Your text, with problems highlighted"></section>
<div id="vc-out" aria-live="polite"></div>
</div>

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
