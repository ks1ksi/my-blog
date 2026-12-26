# ks1ksi.io

Personal blog built with Astro, Tailwind CSS v4, MDX, KaTeX, Giscus, and Pagefind.

## Commands

- Node.js 26.15.0, pinned in `.node-version` and `.tool-versions`
- `npm ci`
- `npm run lint`
- `npm run check`
- `npm test`
- `npm run dev`
- `npm run build`
- `npm run preview`
- `npm run test:browser:install` (one-time local Chromium, WebKit and Firefox installation)
- `npm run test:browser` (after building)
- `npm run audit:layout` (all routes against a running local preview on port 4321)
- `npm run audit:layout -- --large-text` (200% text with archive years and outlines expanded)
- `npm run check:production -- --commit <full commit SHA>`

`build` gates formatting, unit tests, tag taxonomy, and Astro types before
producing the site. Generated checks cover SEO metadata, sitemap coverage,
robots, local links and anchors, image alt quality, math styles, fonts, and the
search index. Playwright covers Chromium, WebKit and Firefox with desktop
and mobile configurations and automated accessibility checks. A clean install
uses strict peer resolution. The content layer is regenerated on each build
so a change in a Markdown plug-in cannot leave stale article metadata.

`dist/build-info.json` identifies the exact source commit and checkout
cleanliness. Production verification requires that identity before checking
public endpoints. See [quality and release checks](docs/quality-and-release.md)
for coverage and limitations.

Astro’s ClientRouter crossfades pages below a fixed header. It restores back/forward positions,
with a reload safeguard that updates the current history entry when storage is
unavailable. The shared header remains visible during swaps.

The build derives two local variable-font subsets from Pretendard. Navigation,
Latin text and interface feedback share a face, while each page loads only its
remaining characters. The build verifies glyph coverage after compression and
includes the original license. JetBrains Mono covers Latin in code, with the
same Korean subsets for comments. Search and failed font requests can load the
original local Unicode ranges on demand.

See the [interface guide](docs/design-system.md) for layout and media details.

## Structure

- `src/pages`: Astro routes for home, blog, tags, RSS, and error pages
- `src/content/blog`: Markdown and MDX posts
- `src/content/images`: images referenced from posts
- `src/layouts` and `src/components`: shared page shell and UI building blocks
- `src/lib`: content/discovery selectors, Markdown helpers, and browser UI modules
- `src/config/site.mjs`: shared canonical URL, locale, and KST timezone
- `src/styles`: theme tokens and ordered base/layout/article/search/responsive styles
- `tests/browser`: navigation, failure-recovery, viewport and accessibility regressions

## Writing Posts

Posts live in `src/content/blog` and use this frontmatter shape:

```md
---
title: Example Title
date: 2026-01-01
tags:
  - life
draft: false
---
```

- `title` and `date` are required
- `description`, `updatedDate`, `tags`, and `draft` are optional
- set `updatedDate` after a meaningful edit; a later day than `date` appears beside the publication date
- `[[wiki links]]` and `![[image embeds]]` are supported through a custom remark plugin
- embedded images should live in `src/content/images`; use meaningful aliases such
  as `![[diagram.png|프로세스 상태가 실행, 준비, 대기 사이에서 바뀌는 과정]]`
- use full/relative paths when multiple notes or images share a basename; missing
  or ambiguous references produce source-located warnings instead of arbitrary links
- keep literal array expressions such as `[[1, 2], [3, 4]]` inside inline code

The starter template is available at `src/content/templates/template.md`.

## Obsidian

Open **`src/content`** as the Obsidian vault. The repository root has separate settings.
See the [Korean writing guide](src/content/글쓰기%20안내.md).

- Use the left ribbon's pen (**Ctrl/Cmd + Shift + B**) to create a dated draft from the shared template. **Ctrl/Cmd + N** still creates a regular note.
- Click the document with a clock (**Ctrl/Cmd + Shift + D**) to resume a draft. In editing view, click the checklist (**Ctrl/Cmd + Shift + Enter**) to check the post and fill missing image descriptions. These commands also appear under 블로그 in the command palette.
- The bundled community plugins require Obsidian 1.13.6 or later. Git authentication and sync settings remain local to each device.
- Uncheck `draft` when the post is ready for the next build. Drafts stay out of the site but are still visible in Git if committed.
- In restricted mode, name a new note in `blog` and insert `template` with **Ctrl/Cmd + Shift + M**.
- The vault-local `blog-writer` plugin runs without network access or a build step. It never commits or pushes changes.

### Shared settings

- shared vault settings are tracked in `src/content/.obsidian`
- personal workspace state in `src/content/.obsidian/workspace.json` is ignored
- plugin files stay tracked so a fresh clone can be opened and edited right away

## Search and syndication

The build indexes published article titles and bodies with Pagefind. The search
field is present in the initial HTML. Press `/`, `Ctrl+K` or `Cmd+K` to open it.
Arrow keys move among results and Escape returns to the previous control.
Test search with `npm run build` followed by `npm run preview` to use a fresh index.

[RSS](https://ks1ksi.io/rss.xml) publishes the 50 most recent full articles with
stable canonical GUIDs, absolute responsive image links, categories and authorship.
Readers get plain code and a single TeX expression per formula. The [sitemap
index](https://ks1ksi.io/sitemap-index.xml) includes the home page, archive and
published posts. Tag pages are available for browsing and marked noindex.

## Credits

Based on [Astro Micro](https://astro.build/themes/details/astro-micro/).
