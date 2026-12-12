# Blog interface

The interface uses Astro-rendered HTML and the ordered style imports in
`src/styles/global.css`. Shared roles live in `src/styles/tokens.css`.

## Visual language

The home page introduces Seungil Kim, the existing role and technology stack,
four topic links, five recent posts and contact links. A pixel illustration
of Seoul and the river shares its geometry with the social previews. The sky,
lights and water change with the color scheme. The SVG needs no network
request or client script.

| Role | Light | Dark |
| --- | --- | --- |
| Page and sticky header | `#fdfdfb` | `#10191c` |
| Raised panel | `#ffffff` | `#172529` |
| Text | `#354245` | `#d4e1e0` |
| Heading | `#152527` | `#f1f8f6` |
| Secondary text | `#5d6d6d` | `#a3b7b5` |
| Links and focus | `#096c5c` | `#7ddabd` |

The mark is defined in `src/lib/brand.ts`. The header, tab icons, Apple touch
icon and Open Graph cards share the path. The cards use a 1200 by 630
border-box canvas. Preserve its edge clearance when adjusting the title,
date, tags or illustration. The Giscus styles under `public/giscus/` mirror
the site palette.

## Typography and layout

- Pretendard supplies the local variable faces. The build separates common
  Latin characters, navigation, dialog text and client feedback from each
  page's remaining glyphs. A downloaded face is decoded before navigation
  when possible. A 600 ms deadline keeps navigation usable on slow links.
- Regular, medium and bold weights are 400, 500 and 680. Article text uses
  17px at the default desktop size and 16px on narrow screens, with units
  relative to the reader's font setting.
- Korean runs wrap at word boundaries. Long URLs and inline code can break
  within a word. Code blocks use JetBrains Mono for Latin and page fonts for
  Korean. Tabs and whitespace are preserved. Only the source scrolls sideways.
- The page container spans up to 64rem. The article container spans up to
  52rem including gutters. Keep its breakpoints in sync with the image
  `sizes` attribute in `src/lib/markdown.ts`.
- Wide lists pair dates and tags with the title and summary. Narrow lists
  stack metadata above each title. The title link covers the row, with
  separate tag links. Visited links use a distinct text color.
- Figures have intrinsic dimensions, responsive variants and descriptive
  alternatives. A lead image can load early. Unlinked figures with alt text
  open in a dialog, retaining the current preview until the full image loads.

## Interaction

- The first Tab reaches the skip link. Current navigation has an underline.
  Focus is visible on links, disclosure controls, buttons and code blocks.
- The theme picker offers 라이트 모드, 다크 모드 and 시스템 설정. It follows the
  system in automatic mode, synchronizes across tabs and uses an in-memory
  fallback when storage is blocked. Browsers without the popover API use an
  explicit disclosure with Escape and outside-click dismissal.
- Archive years and article outlines use native details/summary controls.
  Empty storage leaves the latest two years expanded. The outline is based on
  heading depth and handles skipped levels.
- The search field exists before the index loads. Composition events protect
  Korean typing. Only the latest query may update results. The result list
  scrolls independently when a phone keyboard changes the visual viewport.
- Images support keyboard opening, close, Escape, a separate tab, and toggling
  between fit and full size. Link-wrapped images keep their original behavior.
- The header stays on an opaque background throughout a page swap. Body and
  link colors change together. Reduced-motion preferences disable transitions.

## Checks

See the [release guide](quality-and-release.md) for the browser suite, layout
audit, header filmstrips, generated output validation and deployment identity.
The dated design and performance notes in this directory describe earlier
revisions.
