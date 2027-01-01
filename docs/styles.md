# Styles in bartleby.css

`bartleby.css` gives every project the same type, colors, controls, and page layout. This guide lists what's in it, so you don't have to write a rule that's already there.

A project page made with `bartleby build site` has the styles already. To add them to an app or a page of your own, run:

```sh
bartleby add styles
```

Then link both files in the page's `<head>`, before your own styles:

```html
<link rel="stylesheet" href="styles/fonts.css">
<link rel="stylesheet" href="styles/bartleby.css">
```

Replace `styles` with the path from your page to those files, if it's different.

## Load the body font sooner

A browser finds the fonts only after it reads `fonts.css`. To have the page's text in Hanken Grotesk sooner, put this line before the two links:

```html
<link rel="preload" href="styles/fonts/HankenGrotesk-Latin.woff2" as="font" type="font/woff2" crossorigin>
```

Keep `crossorigin`, even on your own site. Without it, the browser downloads the font twice.

Don't preload the other fonts. Hanken Grotesk and IBM Plex Mono are split into files by character, so a page downloads only the ones it needs. For example, a page with Polish text also gets `HankenGrotesk-LatinExt.woff2`, and one with a file tree in a code block gets `IBMPlexMono-Regular-Pi.woff2`.

Hanken Grotesk and Charter have no Cyrillic, and neither do the IBM Plex Mono files that Bartleby includes. That text uses the reader's own fonts.

## What you get without a class

Plain HTML already has Bartleby's look, so start there:

- **Text:** headings, paragraphs, lists, quotes, links, code, and tables have their type and spacing. Space goes above an element, never below.
- **Media:** images and videos shrink to fit, and `<audio>` fills its container.
- **Buttons and fields:** they're at least 44px tall, and fields fill their container.
- **Accent:** checkboxes, radio buttons, sliders, and progress bars use the project's accent.
- **States:** a disabled control fades, and a toggle button with `aria-pressed="true"` gets a tint and a border.
- **`hidden`:** it hides any element, whatever its class.

This toggle button and disabled button need no styles of their own:

```html
<button type="button" aria-pressed="true">Repeat</button>
<button type="button" disabled>Save</button>
```

## Pick a theme and an accent

Set these on `<html>`:

```html
<html lang="en" data-accent="moss" data-theme="dark">
```

| Attribute | What it does | Values |
| --- | --- | --- |
| `data-accent` | Picks the accent. It also works on any other element, for what's inside it. | `blue`, `coral`, `moss`, `teal`, or `plum` |
| `data-theme` | Forces a theme. Without it, the page follows the system. | `light` or `dark` |

On a page made with `bartleby build site`, the `accent` setting in `bartleby.toml` sets `data-accent` for you.

## Classes

### Page layout

A page is one centered column. Each section has a small label beside its content, or above it on a phone:

```html
<div class="page">
  <main>
    <section class="section" aria-labelledby="usage">
      <h2 class="section-label" id="usage">Usage</h2>
      <div class="section-body">
        <p>Add a feed, then open Lantern to read it.</p>
      </div>
    </section>
  </main>
  <footer class="site-footer">
    <span>Lantern</span>
    <span class="byline">By <a href="https://example.com">Ada Lovelace</a>.</span>
  </footer>
</div>
```

| Class | What it's for |
| --- | --- |
| `page` | The column that holds the whole page |
| `section` | A label and its content. The space between sections stays the same, even when a script wraps each one in an element. |
| `section-label` | The label |
| `section-body` | The content, no wider than about 70 characters |
| `wide-figure` | A figure or demo that's wider than the text. Put it in a `section`, beside `section-body` and not in it. |
| `site-footer` | The last line of the page, with a rule above it. Directly in `page`, it sits at the bottom of the window when the page is short. Links in a `nav` there have no underline. |
| `byline` | Who made the project, in the footer |

A wide figure looks like this:

```html
<figure class="wide-figure">
  <img src="feeds.png" alt="Posts from three feeds in one list" width="1800" height="1200">
  <figcaption>The newest posts come first.</figcaption>
</figure>
```

### Text

```html
<p class="lead">Lantern shows the feeds you follow as one calm list.</p>
<p class="small muted">Updated on Tuesday</p>
```

| Class | What it's for |
| --- | --- |
| `lead` | Larger text, for an introduction |
| `small` | Smaller text |
| `muted` | Quieter text, such as a date |
| `visually-hidden` | Text for screen readers, with nothing on screen |

### Buttons and components

```html
<a class="button" href="guide.html">Read the guide</a>
<button type="button" class="button-primary">Add a feed</button>
<span class="tag">Beta</span>
<div class="card">
  <p>Lantern checks your feeds once an hour.</p>
</div>
```

| Class | What it's for |
| --- | --- |
| `button` | A link that looks like a button. A `<button>` doesn't need it. |
| `button-primary` | The main action. Add it to a `<button>`, or to a link with `button`. |
| `tag` | A short label with an accent fill |
| `card` | A box that stands out from the page |
| `link-list` | A list of links, with no bullets. To describe a link, put a `<span>` after it. Bartleby adds this class to the lists in a page's Writing section and [Docs section](docs-site.md#set-it-up). |
| `retired` | The notice that `bartleby retire` adds, on an `<aside>` |

### Wide tables

A table with many columns can be wider than a phone. To let it scroll without moving the page, put it in a box:

```html
<div class="table-scroll" role="group" aria-label="Download sizes" tabindex="0">
  <table>
    <tr><th>Pages</th><th>Script</th><th>Index</th></tr>
    <tr><td>100</td><td>1.8 kB</td><td>121 kB</td></tr>
  </table>
</div>
```

| Class | What it's for |
| --- | --- |
| `table-scroll` | A box around a table that might not fit. Keep the `tabindex`, so people can scroll it with the keyboard, and say what the table shows in the `aria-label`. |

On a page made with `bartleby build site`, each table you write in Markdown has the box already.

### Copy buttons

On a page made with `bartleby build site`, each block of code has a **Copy** button. To add the buttons to a page of your own, load the script that `bartleby add styles` writes:

```html
<script src="styles/copy-buttons.js" defer></script>
```

Replace `styles` with the path from your page to the script, if it's different.

The script puts each block in a box, with its button:

| Class | What it's for |
| --- | --- |
| `copyable` | The box around a block of code and its **Copy** button. The script adds it, so don't put it in your HTML. |

A block of code is a `<code>` in a `<pre>`, which is what Markdown makes. Some blocks don't get a button:

- **Code in a `wide-figure`**, because it's part of the picture.
- **Code in a custom element**, such as `<my-demo>`, because the element might have a button of its own.
- **Code that another script adds later**, because `copy-buttons.js` runs once, as the page loads.

Without JavaScript, there are no buttons, and everything else works.

### Light and dark images

To show one image in the light theme and another in the dark theme, add both:

```html
<img class="light-only" src="app.png" alt="Lantern's list of posts" width="1800" height="1200" loading="lazy">
<img class="dark-only" src="app-dark.png" alt="Lantern's list of posts" width="1800" height="1200" loading="lazy">
```

| Class | What it's for |
| --- | --- |
| `light-only` | Anything that shows only in the light theme |
| `dark-only` | Anything that shows only in the dark theme |

The images follow `data-theme` when it's set, and the system when it isn't. Keep `loading="lazy"`, so the browser loads only the image it shows. Give both images the same `alt` text, because screen readers skip the hidden one.

A `<picture>` with `media="(prefers-color-scheme: dark)"` follows only the system, so it can show the wrong image when `data-theme` is set. In a README, use `<picture>` anyway, because GitHub removes classes.

## Custom properties

Use these in your own styles, so they match the rest of the page and follow the theme:

```css
.result {
  padding: var(--space-4);
  color: var(--ink-muted);
  background: var(--surface);
  border: var(--border);
  border-radius: var(--radius-md);
}
```

### Change the space between sections

Sections are 120px apart, or 88px on a phone. That suits a page people read. For an app or a tool, set a smaller gap on `:root`, in a stylesheet that loads after `bartleby.css`:

```css
:root {
  --section-gap: 4rem;
}
```

This sets the gap at every screen size, and above the footer too. On a page made with `bartleby build site`, put it in a `<style>` in `site/head.html`. Don't set it on `main`, because the footer is outside it.

### Colors

Each color except `--accent-ink` and the soft tones changes with the theme.

| Property | What it's for |
| --- | --- |
| `--paper` | The page's background |
| `--surface` | The background of a card or code block |
| `--rule` | Thin lines and borders |
| `--ink` | Text |
| `--ink-muted` | Quieter text |
| `--accent` | Links, focus rings, and other accent text and lines |
| `--accent-soft` | Accent fills, such as a tag. Never use it for text. |
| `--accent-ink` | Text on an accent fill |

`--accent` and `--accent-soft` are the ones to use, because they follow `data-accent`. They get their values from these:

| Accent | Text and lines | Fills |
| --- | --- | --- |
| Blue | `--blue` | `--blue-soft` |
| Coral | `--coral` | `--coral-soft` |
| Moss | `--moss` | `--moss-soft` |
| Teal | `--teal` | `--teal-soft` |
| Plum | `--plum` | `--plum-soft` |

### Type

| Font | Size | Line height | What it's for |
| --- | --- | --- | --- |
| `--font-display` | `--text-h1` | `--leading-h1` | The page's title |
| `--font-display` | `--text-h2` | `--leading-h2` | A second-level heading |
| `--font-display` | `--text-h3` | `--leading-h3` | A third-level heading |
| `--font-body` | `--text-lead` | `--leading-lead` | An introduction |
| `--font-body` | `--text-body` | `--leading-body` | Body text |
| `--font-body` | `--text-small` | `--leading-small` | Labels and captions |
| `--font-mono` | `--text-code` | `--leading-code` | A code block |

### Space, borders, and sizes

| Property | What it's for |
| --- | --- |
| `--space-1`, `--space-2`, `--space-3`, `--space-4` | 4px, 8px, 12px, and 16px |
| `--space-5`, `--space-6`, `--space-7`, `--space-8` | 24px, 32px, 48px, and 64px |
| `--border` | A thin line, such as `border: var(--border)` |
| `--radius-sm`, `--radius-md`, `--radius-lg` | Corners of 4px, 8px, and 12px |
| `--control-size` | The minimum height of a button or field, 44px |
| `--measure` | The maximum width of text, about 70 characters |
| `--page-width` | The width of the page's labels and text |
| `--page-gutter` | The space at the sides of the page |
| `--wide-figure-width` | The maximum width of a `wide-figure` |
| `--label-width` | The width of the section labels |
| `--section-gap` | The space between sections |

## What can change

From 1.0, each class, custom property, and data attribute keeps its name, but its look can shift a little. The [stability policy](stability.md) has the details.
