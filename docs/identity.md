# Identity

Bartleby makes every project look and sound like mine: minimal and clean, but cozy and personal. Projects should look related without looking identical. This page describes that identity. The [voice guide](voice.md) covers how the projects sound, and `assets/bartleby.css` holds the exact values.

## The name

Bartleby is named after the copy clerk in Herman Melville's "Bartleby, the Scrivener," who answers every request with "I would prefer not to." This Bartleby does the copying, so you don't have to. The joke is only in the name. Commands, flags, directories, and messages stay plain.

The npm package is `@codesue/bartleby`, and the command is `bartleby`, with no short alias.

## Principles

Use these five principles to decide on design and writing. When two options both pass, pick the one that looks more like a person made it.

- **A person made this.** Every project carries a human trace, such as a byline or one hand-chosen detail.
- **Quiet by default, warm up close.** Surfaces stay calm. Warmth lives in the details: a soft accent, a bookish serif, a small flourish.
- **Show the work, don't sell it.** Lead with a demo, a figure, or a real example, never adjectives. Every release gets a short write-up.
- **Friendly, then precise.** Welcome newcomers in a sentence, then be exact. Humor is one wry line at most, never a running joke.
- **Related, not identical.** Projects share type, palette, voice, and signature details. Each gets its own accent and icon.

## The look

Every project shares one paper-and-ink base, the scrivener's materials, and adds its own accent.

- **Paper and ink.** White paper and near-black ink in light mode, and a warm near-black page in dark mode. Body and muted text pass WCAG AA in both themes.
- **Accents.** Each project picks blue, coral, moss, teal, or plum, or its own hex color. Bartleby is blue. The soft tone fills tags, highlights, and the icon, but never colors text. The stronger tone is for links and focus rings.
- **Type.** Charter, a sturdy, bookish serif, sets headings and makes the page feel warm. Hanken Grotesk keeps body text calm, and IBM Plex Mono sets code. Each site serves its own fonts, with no font service.
- **Space.** Text runs no wider than about 70 characters a line. Corners round slightly, and borders are 1px rules. There are no drop shadows: depth comes from a surface color on the paper.

## Signature details

Two details appear on every project, so the projects read as related even when their accents differ.

### The byline

The site footer ends with a byline that links to my website:

```markdown
By [Suzen Fylke](https://suzenfylke.com).
```

It names a person and points back to me, with no logo, no year, and no "made with love." It goes in the site footer only. READMEs already name who made the project in their Copyright or License section, and posts and newsletters appear on a site that has the byline.

### The icon

Each project's icon is its initial in Charter on a rounded square of its soft accent. The shape stays the same, and only the letter and color change.

- The letter is the light theme's ink color, which reads well on every named accent, so one file works in both themes.
- Bartleby writes `favicon.svg`, a 32px `favicon.png`, and a 180px `apple-touch-icon.png`.
- The icon is only a favicon. It doesn't appear on pages or in Markdown.

## The social preview

A shared link to a project page shows a picture of the page's name, tagline, and address. It's set like the page in dark mode: light ink on the warm near-black, with the address in the project's accent. There's no icon and no byline, so the name stands out.

The picture has room for three lines of tagline, so keep the tagline to 100 characters or fewer. If it doesn't fit, the picture cuts it short after a whole word, and Bartleby warns you.

A page made with `bartleby build site` already has its picture. If you build your site with something else, such as Astro, add the picture yourself:

1. Draw it:

   ```sh
   bartleby add social-preview
   ```

2. Put these tags in the `<head>` of each page:

   ```html
   <meta property="og:image" content="PICTURE_URL">
   <meta property="og:image:width" content="1200">
   <meta property="og:image:height" content="630">
   <meta property="og:image:alt" content="ALT_TEXT">
   <meta name="twitter:card" content="summary_large_image">
   ```

   Replace the following:

   - `PICTURE_URL`: the picture's full address, such as `https://you.github.io/lantern/social-preview.png`
   - `ALT_TEXT`: the text in the picture, such as `Lantern: Find your way around a new codebase.`

## READMEs

A README runs in the order a newcomer needs it: what the project does, how to install it, and how to use it. It ends with a Copyright section, or a License section if the project has a license.

- The tagline and introduction come first, and describe the project in plain words.
- Install and Usage show real commands in code blocks, starting with the smallest example.
- There are no badges. If a status matters, say it in a sentence.

`templates/readme/README.md.njk` is the template `bartleby add readme` fills in.
