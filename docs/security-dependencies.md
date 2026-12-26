# Dependency maintenance

The site is a static Astro build. Development, Markdown conversion, image
processing and font subsetting run on the build host. The browser loads
the generated HTML, scripts, local fonts, image variants and Pagefind index.
Giscus loads on demand when the reader expands the comments section.

## Review on 2026-12-13

The original lockfile produced 20 dependency findings in `npm audit` (five
high, eleven moderate and four low). The updated lockfile produced zero
findings in the same check. This is a snapshot of the registry audit.
Astro 7.5.1 resolves `http-cache-semantics` to 4.3.0. The previous
[cache-policy advisory](https://github.com/advisories/GHSA-ch52-4w7c-c8xp)
concerned the older dependency tree.

The release uses the Node version in `.node-version`, strict peer resolution
and a clean `npm ci`. TypeScript 6.0.3 is the latest compatible version for
`@astrojs/check` 0.9.12, whose peer dependency accepts TypeScript 5 or 6.
Recheck that range when upgrading the checker.

The optional macOS watcher `fsevents` ships a prebuilt binary. The project
denies its install script with npm's `allowScripts` setting. File watching
was checked after a clean install on macOS with this setting.

## Automatic update pull requests

[Dependabot](../.github/dependabot.yml) checks npm packages and GitHub Actions
every Saturday at 09:00 KST and opens pull requests for releases that are at
least seven days old. Minor and patch npm updates share one pull request, and
each major npm update gets its own. The Quality workflow runs on every one.
Nothing merges automatically, because a merge to `main` deploys the site.

TypeScript 7 is ignored until `@astrojs/check` accepts it. When it does, remove
the `typescript` entry from the ignore list. `@types/node` stays on the Node
major in `.node-version`; Dependabot does not update that pinned runtime.

## Scoped resolutions

- SVGO resolves `css-select` 7.0.0 and `css-what` 8.1.0. SVGO 4.1.0 asks for
  `css-select` 6, which depends on a `domutils` 3 release with no fix for the
  [CPU exhaustion advisory](https://github.com/advisories/GHSA-42h4-gpjh-8xhf).
  The site does not enable Astro's SVG optimizer, so SVGO does not run in the
  build. Remove the `css-select` entry once SVGO accepts version 7 itself.
- The math plugins resolve the same KaTeX dependency used by the page CSS.
  Public formulas, the feed and the search index each have separate tests
  for how the expression is presented.

Reassess each override when its parent package changes. After a lockfile
update, verify the dependency tree, audit, generated site and browser behavior
with the same runtime used by CI.

```sh
npm ci
npm ls --all
npm audit
npm outdated
npm run build
npm run test:browser:install
npm run test:browser
```

The build also rejects local development folders copied into the published
output. Keep caches and installation directories outside `public/`.
