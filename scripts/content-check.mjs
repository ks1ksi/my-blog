import fs from "node:fs";
import path from "node:path";
import { attrs, readPages, text, walk } from "./site-output.mjs";
import { SITE_URL } from "../src/config/site.mjs";

const root = path.resolve(process.argv[2] ?? "dist");
const origin = new URL(SITE_URL).origin;
const failures = [];
for (const unexpected of [
  ".astro",
  "node_modules",
  "dist",
  ".git",
  ".env",
  ".env.production",
  "src",
  "tmp",
]) {
  if (fs.existsSync(path.join(root, unexpected)))
    failures.push(`unexpected development artifact in output: ${unexpected}`);
}
const pages = readPages(root);
let posts = 0;
let mathPages = 0;
let images = 0;
let imageCandidates = 0;
let checkedLinks = 0;
const indexableUrls = new Set();
let sharedFontCss;
const fail = (page, message) => failures.push(`${page.relative}: ${message}`);
function fileForUrl(url) {
  if (url.pathname === "/404/") return path.join(root, "404.html");
  const target = path.join(root, decodeURIComponent(url.pathname));
  return fs.existsSync(target) && fs.statSync(target).isDirectory()
    ? path.join(target, "index.html")
    : target;
}

// A wildcard preserves the old path's case. Check that exact migration
// redirects also cover the slash variant before those wildcard rules run.
const redirects = new Map();
const publishedPaths = new Set(
  [...pages.values()].map((page) => page.url.href),
);
const rules = fs.readFileSync(path.join(root, "_redirects"), "utf8");
for (const line of rules.split(/\r?\n/)) {
  if (!line.trim() || line.trim().startsWith("#")) continue;
  const [source, dest, status] = line.trim().split(/\s+/);
  if (source.includes("*")) continue;
  const target = new URL(dest, origin);
  if (
    status !== "301" ||
    target.origin !== origin ||
    !(dest.endsWith("/")
      ? publishedPaths.has(target.href)
      : fs.existsSync(fileForUrl(target))) ||
    redirects.has(source) ||
    target.href === new URL(source, origin).href
  )
    failures.push(`invalid or duplicate redirect: ${line}`);
  redirects.set(source, dest);
}
for (const [source, dest] of redirects) {
  if (!dest.endsWith("/")) continue;
  const other = source.endsWith("/") ? source.slice(0, -1) : source + "/";
  if (redirects.get(other) !== dest)
    failures.push(`missing matching redirect: ${other} -> ${dest}`);
}

for (const page of pages.values()) {
  const nodes = page.nodes.map((node) => ({
    tag: node.tagName,
    ...attrs(node),
  }));
  const ids = new Set();
  for (const node of nodes) {
    if (!node.id) continue;
    if (ids.has(node.id)) fail(page, `duplicate id: ${node.id}`);
    ids.add(node.id);
  }
  const fontStyles = page.nodes.filter(
    (node) => node.tagName === "style" && "data-page-font" in attrs(node),
  );
  const fontPreloads = nodes.filter(
    (node) =>
      node.tag === "link" &&
      node.rel === "preload" &&
      node.as === "font" &&
      !("data-math-font" in node),
  );
  const uiFontStyles = page.nodes.filter(
    (node) => node.tagName === "style" && "data-ui-font" in attrs(node),
  );
  const uiFontCss =
    uiFontStyles[0]?.childNodes?.map((node) => node.value ?? "").join("") ?? "";
  const fontCss =
    fontStyles[0]?.childNodes?.map((node) => node.value ?? "").join("") ?? "";
  const fontStacks = page.nodes.filter(
    (node) => node.tagName === "style" && "data-page-font-stack" in attrs(node),
  );
  const stackCss =
    fontStacks[0]?.childNodes?.map((node) => node.value ?? "").join("") ?? "";
  const family = fontStyles[0] && attrs(fontStyles[0])["data-page-font"];
  sharedFontCss ??= uiFontCss;
  const pageFace = Boolean(fontStyles.length || fontStacks.length);
  if (
    uiFontStyles.length !== 1 ||
    !uiFontCss.includes(fontPreloads[0]?.href) ||
    !uiFontCss.includes("font-display:swap") ||
    uiFontCss !== sharedFontCss ||
    fontPreloads.length !== (pageFace ? 2 : 1) ||
    !fontPreloads.every(
      (link) => "crossorigin" in link && link.type === "font/woff2",
    ) ||
    (pageFace &&
      (fontStyles.length !== 1 ||
        fontStacks.length !== 1 ||
        !family ||
        !fontCss.includes(`font-family:"${family}"`) ||
        !stackCss.includes(`--font-page:"${family}"`) ||
        !fontCss.includes(fontPreloads[1]?.href) ||
        !fontCss.includes("font-display:swap"))) ||
    (!pageFace &&
      nodes.some(
        (node) => node.tag === "article" && "data-pagefind-body" in node,
      ))
  ) {
    fail(page, "missing or inconsistent shared/page fonts");
  }
  const meta = (name) =>
    nodes.find(
      (node) =>
        node.tag === "meta" && (node.name === name || node.property === name),
    )?.content;
  const canonical = nodes.find(
    (node) => node.tag === "link" && node.rel === "canonical",
  )?.href;
  if (canonical !== page.url.href)
    fail(page, `canonical must identify this page: ${canonical}`);
  if (meta("og:url") !== canonical) fail(page, "og:url differs from canonical");
  if (!meta("robots")?.includes("noindex")) indexableUrls.add(page.url.href);
  const post =
    page.relative.startsWith("blog/") && page.relative !== "blog/index.html";
  const styles = page.nodes
    .filter((node) => node.tagName === "style")
    .map(text)
    .join("\n");
  if (
    styles.includes(".article-heading") !== post ||
    styles.includes(".hero-description") !== (page.relative === "index.html")
  )
    fail(page, "page-specific styles do not match the route");
  if (post) {
    posts++;
    if (!styles.includes("/_astro/jetbrains-mono-code-"))
      fail(page, "article CSS does not use the optimized code font");
    for (const pre of page.nodes.filter(
      (node) =>
        node.tagName === "pre" &&
        attrs(node).class?.split(/\s+/).includes("astro-code"),
    )) {
      if (
        !attrs(pre.parentNode).class?.split(/\s+/).includes("copy-code-wrapper")
      )
        fail(page, "highlighted code is missing its static toolbar frame");
    }
    if (!nodes.some((node) => "data-pagefind-body" in node))
      fail(page, "missing search body");
    const published = Date.parse(meta("article:published_time"));
    const modified = Date.parse(meta("article:modified_time"));
    if (
      !Number.isFinite(published) ||
      !Number.isFinite(modified) ||
      modified < published
    )
      fail(page, "invalid publication/modification dates");
  }
  const hasImages = nodes.some((node) => node.tag === "img");
  if (post && hasImages !== ids.has("image-viewer"))
    fail(page, "image viewer must match article images");
  const hasMath = nodes.some((node) =>
    node.class?.split(/\s+/).includes("katex"),
  );
  const mathStyle = nodes.some(
    (node) => node.tag === "style" && "data-math-css" in node,
  );
  const mathPreloads = nodes.filter((node) => "data-math-font" in node);
  if (
    mathPreloads.length &&
    (!hasMath ||
      mathPreloads.length !== 2 ||
      !mathPreloads.every(
        (link) =>
          link.rel === "preload" &&
          link.as === "font" &&
          "crossorigin" in link &&
          styles.includes(link.href),
      ))
  )
    fail(page, "math fonts must match the rendered math stylesheet");
  if (hasMath) mathPages++;
  if (hasMath !== mathStyle)
    fail(page, "math stylesheet does not match rendered formulas");
  for (const node of nodes) {
    if (node.tag === "a" && !node.href) fail(page, "anchor without an address");
    if (node.tag === "img") {
      images++;
      if (!node.src || !(Number(node.width) > 0 && Number(node.height) > 0))
        fail(page, "image requires a source and dimensions");
      if (node.srcset && !node.sizes)
        fail(page, "responsive image is missing sizes");
      if (
        node.srcset &&
        node["data-astro-image"] === "constrained" &&
        !styles.includes(`aspect-ratio:${node.width}/${node.height}}`)
      )
        fail(
          page,
          `responsive image is missing its reserved aspect ratio: ${node.src}`,
        );
      for (const candidate of node.srcset?.split(/,\s+/) ?? []) {
        const [src, size] = candidate.trim().split(/\s+/);
        const target = new URL(src, page.url);
        if (target.origin !== origin) continue;
        imageCandidates++;
        if (!/^\d+w$/.test(size) || !fs.existsSync(fileForUrl(target)))
          fail(page, `invalid local image candidate: ${candidate}`);
      }
      if (typeof node.alt !== "string") fail(page, "image is missing alt text");
      // Empty alt is valid for a genuinely decorative image. File names are
      // never a useful replacement for the content of an article diagram.
      if (
        /\.(?:avif|gif|jpe?g|png|svg|webp)(?:[?#].*)?$/i.test(
          node.alt?.trim() ?? "",
        )
      )
        fail(page, `image alt is a filename: ${node.alt}`);
    }
    if (node.class?.split(/\s+/).includes("katex-error"))
      fail(page, `invalid formula: ${node.title}`);
    const value =
      node.tag === "a"
        ? node.href
        : ["img", "script"].includes(node.tag)
          ? node.src
          : node.tag === "link"
            ? node.href
            : undefined;
    if (!value) continue;
    const target = new URL(value, page.url);
    if (target.origin !== origin) continue;
    checkedLinks++;
    const targetFile = fileForUrl(target);
    if (!fs.existsSync(targetFile)) {
      fail(page, `missing local target: ${value}`);
      continue;
    }
    if (
      node.tag === "a" &&
      target.hash &&
      pages.has(targetFile) &&
      !pages.get(targetFile).ids.has(decodeURIComponent(target.hash.slice(1)))
    )
      fail(page, `missing anchor: ${value}`);
  }
}
const fontLicense = path.join(root, "_astro/pretendard-OFL.txt");
if (
  !fs.existsSync(fontLicense) ||
  !fs.readFileSync(fontLicense, "utf8").includes("SIL OPEN FONT LICENSE")
)
  failures.push("missing original font license");
const sitemapPaths = walk(root).filter((file) =>
  /sitemap-\d+\.xml$/.test(file),
);
const sitemapUrls = new Set(
  sitemapPaths.flatMap((file) =>
    [...fs.readFileSync(file, "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1],
    ),
  ),
);
for (const url of indexableUrls)
  if (!sitemapUrls.has(url)) failures.push(`sitemap: missing ${url}`);
for (const url of sitemapUrls)
  if (!indexableUrls.has(url)) failures.push(`sitemap: unexpected ${url}`);
const robots = fs.readFileSync(path.join(root, "robots.txt"), "utf8");
if (
  !robots.includes(`${origin}/sitemap-index.xml`) ||
  /^Disallow:\s*\/\s*$/im.test(robots)
)
  failures.push("robots.txt must advertise the sitemap and allow crawling");
const index = JSON.parse(
  fs.readFileSync(path.join(root, "pagefind/pagefind-entry.json"), "utf8"),
);
const indexedPages = Object.values(index.languages).reduce(
  (sum, language) => sum + language.page_count,
  0,
);
if (indexedPages !== posts)
  failures.push(`search must index ${posts} posts, got ${indexedPages}`);
console.log(
  JSON.stringify(
    {
      pages: pages.size,
      posts,
      mathPages,
      images,
      imageCandidates,
      checkedLinks,
      redirects: redirects.size,
      sitemapUrls: sitemapUrls.size,
      indexedPages,
      failures,
    },
    null,
    2,
  ),
);
if (failures.length) process.exit(1);
