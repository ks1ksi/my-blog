# Quality checks and release verification

## Required commands

Use the Node.js version in `.node-version` (26.15.0).

```sh
npm ci
npm run build
npm run test:browser:install
npm run test:browser
```

`npm run build` fails before generating a deployable site when formatting, unit
regressions, or tag taxonomy checks fail. It then runs Astro's type checker and
static build, font subsetting, generated SEO/content checks, and build metadata.
`npm run build:site` is the internal build stage; do not use it as the hosting
build command because it deliberately omits the preceding quality gates.
`npm run check:ci` runs the normal build and then browser tests after browsers
have been installed.

`.npmrc` enables strict peer dependency resolution. The legacy-peer-deps bypass
was removed after a strict resolution dry run and a clean `npm ci` succeeded.
The KaTeX renderer and its swap stylesheet use one version. See the
[dependency notes](./security-dependencies.md) for the scoped overrides.

`npm run check:seo` parses the generated HTML, XML feeds and sitemaps.
It compares article URLs, publication dates, authorship, dates in structured
data, and the RSS order against the archive. It compares feed prose, images
and code to rendered posts and inspects PNG dimensions and border pixels.
`npm run check:content` checks internal links, anchors, IDs, image candidates,
the search index, shared and per-page fonts, and generated-directory leaks.
It verifies that explicit redirects resolve to published targets and that
legacy page URLs work both with and without a trailing slash.
Both commands use existing build output.

## Browser coverage

The Quality workflow runs on pull requests, main pushes, quality/** pushes, and
manual dispatch. One job runs `npm ci` and the gated build, then parallel jobs
test that same build in Chromium (desktop and mobile), Firefox, desktop WebKit
and mobile WebKit. When adding a Playwright project, add it to the matrix in
`.github/workflows/quality.yml` too. The projects
cover desktop Chromium, Firefox and WebKit, plus Chromium and WebKit with
mobile device emulation. The suite exercises the following behavior.

- Keyboard skip navigation, dialog focus containment, Escape, and focus return
- Search results through Astro navigation, reopening, browser Back and Forward,
  replacement stylesheets, load failure/retry, and interrupted loading
- Theme persistence, system appearance, and local/session storage denial
- Article heading links, native hash history, and back-to-top
- Tag colors, post counts, full-height links and navigation labels at larger text sizes.
  A pixel comparison changes the accent in the same browser and checks that
  the hash changes while the letters keep their color in both themes.
- One HTML request per tag activation on a delayed connection, with the
  client router still active. Prefetched pages are handed to the router from
  memory (`src/lib/client/prefetch.ts`), because Cloudflare Pages revalidates
  HTML and Astro's own prefetching could download the same archive twice.
- Clipboard and deferred comment loading, including failure and retry
- Code frames and keyboard focus while enhancement scripts are delayed
- Responsive image height before and after decoding a rounded image candidate
- 320px reflow, up to 200% text size, and dialog bounds. With reduced motion
  enabled, capture each frame during text enlargement and restoration to catch
  transient header overflow.
- Font recovery, blocked storage, popover and dialog fallbacks and cross-tab themes
- Full-resolution media, failed image downloads, image zoom and focus return
- Search while the engine loads, result pagination, and keyboard traversal
- Short mobile viewports and simulated visual-viewport keyboard resize/pan,
  result scrolling, focus retention, subscription cleanup, and desktop centering
- Minimal home/article navigation and representative WCAG A/AA axe scans, including
  dark mode and populated search

Third-party comments are intercepted in tests; they never post a comment or
require an external account. Failure traces, screenshots, HTML reports, and axe
results are retained as workflow artifacts for seven days. The suite
uses no credentials. Browser tests inspect the built site via `astro preview`;
`PLAYWRIGHT_BASE_URL` can point at an explicitly selected origin when checking
an existing deployment.

Automated axe checks do not establish full WCAG conformance. Playwright WebKit
is not a test on actual Safari hardware; mobile emulation does not establish
physical iPhone or Samsung Internet behavior. Manual device, screen-reader,
visual, and real user performance verification remain separate.

### Performance measurements

`node scripts/measure-build.mjs dist` reports uncompressed and gzip sizes for
the homepage, including the preloaded WOFF2 files and static module imports.
The homepage HTML already contains the inline CSS. Count it only once.

After deployment, audit the same clean commit in the default Chrome installation
and in the separate browser installed by Playwright. Use separate working
directories to preserve both sets of JSON reports.

```sh
export AUDIT_COMMIT="$(git rev-parse HEAD)"
audit="$PWD/scripts/lighthouse-audit.mjs"
mkdir -p tmp/audit/default tmp/audit/testing
(cd tmp/audit/default && node "$audit")
export CHROME_PATH="$(node -p 'require("@playwright/test").chromium.executablePath()')"
(cd tmp/audit/testing && node "$audit")
```

Keep every run. Compare the median of the three mobile runs per page, and
report the individual desktop run. The summary records total transfer, external
transfer and render-blocking origins to help diagnose browser-specific changes.
The audit uses the default Lighthouse throttling and scoring in both browsers.
Lab scores vary with the host, browser, and network. See [Chrome's scoring
guide](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring/).

### Local checks across all pages

Run `npm run preview -- --host 127.0.0.1 --port 4321` after a production
build. Run `npm run audit:layout` to check every built route in Chromium,
Firefox and WebKit at 320, 390, 768 and 1280 CSS pixels. The report goes
to `render-audit/layout.json`. Repeat with `npm run audit:layout -- --large-text`
to check 200% text with archive years and outlines expanded. This writes
`render-audit/layout-large.json`. Run `node scripts/header-render-audit.mjs` to
inspect navigation filmstrips for both themes. Stop the preview with
`npm run preview -- stop` when using Astro's background mode.

## Exact-commit deployment check

Every normal build writes `/build-info.json` with only a schema version, full
Git commit SHA, and clean/dirty state. No environment dumps, tokens, usernames,
local paths, or source contents are included. Cloudflare Pages/GitHub commit
environment values must match checkout HEAD when Git is available. Modified
worktrees and unverifiable cleanliness cannot pass release verification.

After a clean committed release has deployed:

```sh
npm run check:production -- --commit FULL_GIT_SHA --wait-seconds 600
```

The default origin comes from `src/config/site.mjs`. To inspect a preview,
append `--url https://the-preview-origin.example`. The checker requires the
explicit full expected SHA, bypasses normal caches, checks build identity both
before and after ten public endpoint checks, and returns a
nonzero status on failure or timeout. An HTTP 200 alone is never considered
proof that the requested commit deployed. The checks cover home, archive,
tags, the RSS response type and full-text markup, robots, both sitemaps,
Pagefind and its Korean index, and the social image dimensions. The checker
rejects duplicate Cache-Control max-age directives. The single
`/sitemap-*.xml` rule covers both the sitemap index and its children. The metadata
identifies the sampled deployment. Other CDN edges can take longer to converge.

The workflow does not change repository branch protection, hosting settings,
access, or deployment permissions. Existing main auto-deploy still uses its
configured build command. To verify browser tests before deployment without
changing those settings, push a `quality/**` branch, wait for Quality on its
exact SHA, then move main to that same tested commit. If main is pushed first,
browser CI and hosting may run concurrently. The normal build's formatting,
unit, tag, type, and generated-output gates still run in the hosting build.

## References

- [Playwright CI setup](https://playwright.dev/docs/ci-intro)
- [Playwright accessibility testing](https://playwright.dev/docs/accessibility-testing)
- [Playwright projects and device emulation](https://playwright.dev/docs/test-projects)
- [Dependency security assessment](./security-dependencies.md)
