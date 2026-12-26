# Blog interface

The interface uses Astro-rendered HTML and the ordered style imports in
`src/styles/global.css`. Shared roles live in `src/styles/tokens.css`.

## Visual language

The home page introduces Seungil Kim, the existing role and technology stack,
five recent posts and contact links. Topic links live in search, next to the
tag index. A pixel cross-section
shows Teheran-ro at Yeoksam: office towers, Gangnam Finance Center and
Centerfield above the street, and line 2 below it. `src/lib/city-scene.ts`
draws it at build time and the colors change with the color scheme. It renders
inline without JavaScript. One train passes on the first visit, and a tap on
the tunnel sends the next one. The social previews still use the river scene
in `src/lib/river-scene.ts`.

The page is a neutral near-white or near-black with one indigo accent, so the
illustration and code carry the color. Article links retain their underline,
including when visited.

| Role                   | Light     | Dark      |
| ---------------------- | --------- | --------- |
| Page and sticky header | `#fcfcfd` | `#0c0c0e` |
| Raised panel           | `#ffffff` | `#18181c` |
| Mark and dot           | `#5650c8` | `#a9a4f7` |
| Text                   | `#3c3d46` | `#cfd0d8` |
| Heading                | `#17171c` | `#f7f7f9` |
| Secondary text         | `#62636d` | `#9a9ba7` |
| Links and focus        | `#5650c8` | `#a9a4f7` |

The first letter of `ks1ksi` is the brand mark. The header and Open Graph cards
use the same vector lettering from `src/lib/brand.ts`. Both k stems share a
baseline and top edge, even when fonts are blocked. Below 20rem of available
header width the first letter stands alone and the home link keeps its
accessible name.

The SVG tab icon follows the browser theme. Its ICO fallback includes 16, 32
and 48px images with transparent corners. Home screen icons reverse the same
mark onto the brand color. The maskable variant leaves extra room for a circular crop.
The icon and share image URLs include a revision derived from the artwork.
The original paths still work for clients that request them directly.

The cards use a 1200 by 630 border-box canvas. Preserve its edge clearance when
adjusting the title, date, tags or illustration. The Giscus styles under `public/giscus/` mirror
the site palette. The theme tests check the shared colors, code highlighting,
comment actions, text and interactive elements in both modes.

## Typography and layout

- Pretendard supplies the local variable faces. The build separates common
  Latin characters, navigation, dialog text and client feedback from each
  page's remaining glyphs. A downloaded face is decoded before navigation
  when possible. A 600 ms deadline keeps navigation usable on slow links.
- Regular, medium and bold weights are 400, 500 and 620. Article text uses
  17px at the default desktop size and 16px on narrow screens, with units
  relative to the reader's font setting.
- Korean runs wrap at word boundaries. Deep lists limit indentation on
  narrow screens. Long URLs and inline code can break within a word. Code
  blocks use JetBrains Mono for Latin and page fonts for Korean. Tabs and
  whitespace are preserved. Wide code blocks, tables and standalone formulas
  scroll within the reading column. Formulas within prose stay inline.
- The page container spans up to 64rem. The article container spans up to
  52rem including gutters. Keep its breakpoints in sync with the image
  `sizes` attribute in `src/lib/markdown.ts`.
- Lists read like an inbox: the title, the date and a short description. From
  45rem of available width everything shares one line with the tags. On narrow
  screens the home page and related posts show the description in full, at most
  two lines, and the archive and tag lists show titles only. The title link
  covers the row, with separate tag links.
- Below 768px a bottom bar holds the tabs and search within thumb reach. In an
  article it shows Back, the current section and the reading progress, and
  opens the outline as a sheet that drags shut. The article title moves into
  the header once it scrolls away. The bar is solid, not blurred.
- `TagName` puts the literal hash in its own span. CSS `::first-letter` can
  include both a leading punctuation mark and the next letter. Keep the tag
  link as tall as its grid cell when a neighboring name wraps.
- Figures have intrinsic dimensions, responsive variants and descriptive
  alternatives. A lead image can load early. Unlinked figures with alt text
  open in a dialog, retaining the current preview until the full image loads.

## Interaction

- Restrict mouse hover styles to `@media (hover: hover)`. Touch browsers
  can retain `:hover` after a tap and after Back navigation. Use the
  `hover-or-focus` variant for styles shared with keyboard focus, which
  also works on touch screens with an external keyboard.
- The first Tab reaches the skip link. Current navigation has a tinted
  background, plus an underline in forced colors.
  Focus is visible on links, disclosure controls, buttons and code blocks.
- The theme picker offers 라이트 모드, 다크 모드 and 시스템 설정. It follows the
  system in automatic mode, synchronizes across tabs and uses an in-memory
  fallback when storage is blocked. Browsers without the popover API use an
  explicit disclosure with Escape and outside-click dismissal.
- Archive years and article outlines use native details/summary controls.
  Empty storage leaves the latest two years expanded. The outline is based on
  heading depth and handles skipped levels. Only the vertical stroke of the
  year marker animates. A clicked year
  unfolds and folds only as far as the screen shows, and an open year keeps its
  heading below the header on screens at least 600px tall. Closing it there
  keeps the heading under the pointer.
- Wide screens (84rem) show the outline beside the article instead of the
  disclosure. One marker slides to the section being read.
- Search opens as a palette anchored near the top, so results grow downward.
  Shortcuts fill the empty state. Earlier results stay dimmed until new ones
  arrive, and Enter never opens a dimmed result. A paused Hangul composition
  is searched without its trailing consonant.
- The homepage train shifts one pixel per step when the theme changes.
  Activating the bridge starts one four-second lap. Two more activations
  raise the speed to 1.6× and 2.2× without restarting the lap. The button
  stays over the bridge, accepts keyboard input and leaves scrolling and
  pinch zoom to the browser. Reduced motion stops the ride, hides the button
  and centers the train. Social cards always show the centered train.
- Only fine pointers with hover and no coarse input move navigation arrows.
  Link hit areas stay fixed. Post tags have a minimum 44px target in both
  dimensions when any coarse pointer is available.
- The search field exists before the index loads. Composition events protect
  Korean typing. Only the latest query may update results. The result list
  scrolls independently when a phone keyboard changes the visual viewport.
- Images support keyboard opening, close, Escape, a separate tab, and toggling
  between fit and full size. At full size, Tab reaches the image and arrow
  keys pan it. Overflowing captions also join the Tab order. Link-wrapped images
  keep their original behavior.
- The header stays on an opaque background throughout a page swap. Body and
  link colors change together. Reduced-motion preferences disable transitions.
- Page navigation stays an instant swap: three earlier transitions flashed on
  the owner's phone (`docs/header-stability-2026-10-13.md`). On phones the new
  page's content alone settles 2rem from the side it lives on, readable from
  its first frame. The header and the bottom bar never take part.
- Other motion lives in `src/styles/motion.css` and starts from a reader's
  action. The tapped row stays lit, and a progress line appears if the next
  page takes longer than 800 ms. Pressed styles replace the tap highlight.
- Image zoom moves the photo from its thumbnail and back. A second close
  request finishes the motion at once.

## Checks

See the [release guide](quality-and-release.md) for the browser suite, layout
audit, header filmstrips, generated output validation and deployment identity.
The dated design and performance notes in this directory describe earlier
revisions.
