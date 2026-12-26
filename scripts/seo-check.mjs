import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { APP_ICONS, brandAssetPath, faviconSvg } from "../src/lib/brand.ts";
import { homeOgImagePath, postOgImagePath } from "../src/lib/og-card.ts";
import { SITE_URL, SITE_LOCALE } from "../src/config/site.mjs";
import {
  array,
  attrs,
  elements,
  parseXml,
  readPages,
  text,
  walk,
} from "./site-output.mjs";
import { articleSnapshot, checkFeed } from "./feed-check.mjs";

const root = path.resolve(process.argv[2] ?? "dist");
const pages = readPages(root);
const posts = new Map();
const previews = new Set();
const failures = [];
const titles = new Set();
const descriptions = new Set();
let archive = [];

const check = (file, message) => failures.push({ file, problems: [message] });
const siteUrl = (pathname) => new URL(pathname, SITE_URL).href;
const naverVerification = "bf086187e0346e29d6a4cc46934cf84a85d74c76";

if (!pages.size) throw new Error("No generated HTML. Build the site first.");

const iconFiles = [
  ["icon", "/favicon.ico", "48x48"],
  ["icon", "/favicon.svg", "any"],
  ["apple-touch-icon", "/apple-touch-icon.png", "180x180"],
  ["manifest", "/site.webmanifest"],
];
const svg = fs.readFileSync(path.join(root, "favicon.svg"), "utf8");
if (svg.trim() !== faviconSvg())
  check("favicon.svg", "stale or missing artwork");
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, "site.webmanifest"), "utf8"),
);
for (const { name, size, purpose } of APP_ICONS) {
  const file = `/icons/${name}.png`;
  const icon = manifest.icons?.find((i) => i.src === brandAssetPath(file));
  if (
    icon?.sizes !== `${size}x${size}` ||
    icon.type !== "image/png" ||
    icon.purpose !== purpose
  )
    check("site.webmanifest", `missing or invalid ${file}`);
  const png = await sharp(path.join(root, file)).metadata();
  if (png.format !== "png" || png.width !== size || png.height !== size)
    check(file, "launcher icon must match the declared resolution");
}

for (const { relative, nodes, url } of pages.values()) {
  const problems = [];
  const observed = nodes.map((node) => ({ tag: node.tagName, ...attrs(node) }));
  const meta = (name) =>
    observed.find(
      (node) =>
        node.tag === "meta" && (node.name === name || node.property === name),
    )?.content;
  const link = (rel) =>
    observed.find((node) => node.tag === "link" && node.rel === rel);
  for (const [rel, file, sizes] of iconFiles) {
    const href = brandAssetPath(file);
    if (
      !observed.some(
        (node) =>
          node.tag === "link" &&
          node.rel === rel &&
          node.href === href &&
          node.sizes === sizes,
      )
    )
      problems.push(`invalid ${rel} link or sizes for ${file}`);
  }
  const canonical = link("canonical")?.href;
  const title = text(nodes.find((node) => node.tagName === "title")).trim();
  const description = meta("description")?.trim();
  const image = meta("og:image");
  const home = relative === "index.html";
  const post = relative.startsWith("blog/") && relative !== "blog/index.html";
  const noindex = relative.startsWith("tags/") || relative === "404.html";
  const h1 = nodes.filter((node) => node.tagName === "h1");
  const structured = [];
  for (const node of nodes) {
    if (node.tagName !== "script" || attrs(node).type !== "application/ld+json")
      continue;
    try {
      structured.push(...array(JSON.parse(text(node))));
    } catch {
      problems.push("invalid JSON-LD");
    }
  }
  const schema = (type) => structured.find((item) => item?.["@type"] === type);
  if (structured.some((item) => item?.["@context"] !== "https://schema.org"))
    problems.push("invalid schema context");
  if (h1.length !== 1 || !text(h1[0]).trim())
    problems.push("expected one nonempty h1");
  if (observed.find((node) => node.tag === "html")?.lang !== "ko")
    problems.push("expected lang=ko");
  if (
    !title ||
    !description ||
    [title, description].some((value) => value?.includes("\uFFFD"))
  )
    problems.push("missing or damaged title or description");
  if (!noindex) {
    if (titles.has(title)) problems.push("duplicate page title");
    if (descriptions.has(description))
      problems.push("duplicate page description");
    titles.add(title);
    descriptions.add(description);
  }
  if (
    canonical !== url.href ||
    !canonical?.endsWith("/") ||
    observed.filter((n) => n.rel === "canonical").length !== 1
  )
    problems.push(
      "expected one self-referential canonical URL with a trailing slash",
    );
  const robots =
    meta("robots")
      ?.split(",")
      .map((val) => val.trim()) ?? [];
  if (
    !robots.includes("follow") ||
    robots.includes("noindex") !== noindex ||
    (!noindex &&
      (!robots.includes("index") ||
        !robots.includes("max-image-preview:large")))
  )
    problems.push("unexpected crawler directives");
  if (
    link("alternate")?.href !== siteUrl("/rss.xml") ||
    link("alternate")?.type !== "application/rss+xml"
  )
    problems.push("missing RSS discovery link");
  for (const prefix of ["og", "twitter"]) {
    if (
      meta(`${prefix}:title`) !== title ||
      meta(`${prefix}:description`) !== description ||
      meta(`${prefix}:url`) !== canonical ||
      meta(`${prefix}:image`) !== image ||
      !meta(`${prefix}:image:alt`)
    )
      problems.push(`inconsistent ${prefix} preview`);
  }
  const expectedImage = siteUrl(
    post
      ? postOgImagePath(
          url.pathname.slice("/blog/".length, -1),
          meta("og:title").replace(` | ${meta("og:site_name")}`, ""),
        )
      : homeOgImagePath(),
  );
  if (
    image !== expectedImage ||
    meta("og:image:type") !== "image/png" ||
    meta("og:image:width") !== "1200" ||
    meta("og:image:height") !== "630" ||
    meta("twitter:card") !== "summary_large_image" ||
    meta("og:locale") !== "ko_KR" ||
    meta("og:type") !== (post ? "article" : "website")
  )
    problems.push("invalid preview URL, dimensions, language or type");
  previews.add(expectedImage);

  if (home) {
    if (meta("naver-site-verification") !== naverVerification)
      problems.push("missing Naver verification");
    const website = schema("WebSite");
    if (
      website?.url !== SITE_URL ||
      website?.inLanguage !== SITE_LOCALE ||
      !website?.publisher?.sameAs?.length ||
      website?.name !== meta("og:site_name")
    )
      problems.push("invalid WebSite identity");
  } else if (relative !== "404.html") {
    const crumbs = schema("BreadcrumbList")?.itemListElement;
    if (
      crumbs?.[0]?.item !== SITE_URL ||
      crumbs.at(-1)?.item !== canonical ||
      crumbs.some((item, index) => !item.name || item.position !== index + 1)
    )
      problems.push("invalid breadcrumb path");
  }
  if (relative === "blog/index.html") {
    archive = observed
      .filter((node) => node.tag === "a" && node.class === "post-link")
      .map((node) => siteUrl(node.href));
    if (schema("CollectionPage")?.url !== canonical)
      problems.push("invalid article collection");
  }
  if (post) {
    const data = schema("BlogPosting");
    const published = meta("article:published_time");
    const modified = meta("article:modified_time");
    if (
      !published ||
      !modified ||
      data?.datePublished !== published ||
      data?.dateModified !== modified ||
      !(Date.parse(modified) >= Date.parse(published))
    )
      problems.push("invalid or mismatched article dates");
    if (
      data?.url !== canonical ||
      data?.mainEntityOfPage?.["@id"] !== canonical ||
      data?.headline !== text(h1[0]).trim() ||
      data?.description !== description ||
      data?.image !== image ||
      data?.inLanguage !== SITE_LOCALE ||
      data?.author?.name !== meta("author") ||
      data?.publisher?.["@id"] !== siteUrl("#author") ||
      data?.isPartOf?.["@id"] !== siteUrl("#website")
    )
      problems.push("BlogPosting must match visible article and metadata");
    const article = nodes.find(
      (node) =>
        node.tagName === "article" && "data-pagefind-body" in attrs(node),
    );
    const linkedProblems = new Set();
    const anchors = article
      ? elements(article).filter((node) => node.tagName === "a")
      : [];
    for (const anchor of anchors) {
      const label = text(anchor).trim().replace(/\s+/g, " ");
      const href = attrs(anchor).href;
      const problem = href?.match(
        /^https?:\/\/(?:www\.)?acmicpc\.net\/problem\/(\d+)(?:[/?#]|$)/i,
      )?.[1];
      if (problem) {
        linkedProblems.add(problem);
        const number = label.match(/^백준\s*(\d+)번/)?.[1];
        if (number && number !== problem)
          problems.push(`problem link number differs from "${label}": ${href}`);
      }
      if (
        /^(여기|여기를 클릭|클릭|링크|자세히 보기|click here|here)$/i.test(
          label,
        )
      )
        problems.push(`describe the destination of "${label}": ${href}`);
    }
    const mainProblem = data?.headline?.match(/^백준\s*(\d+)번/)?.[1];
    if (mainProblem && linkedProblems.size && !linkedProblems.has(mainProblem))
      problems.push(
        `article title and problem links disagree on ${mainProblem}`,
      );
    if (article && data)
      posts.set(canonical, { data, snapshot: articleSnapshot(article) });
    else problems.push("missing article or BlogPosting");
  }
  if (problems.length) failures.push({ file: relative, problems });
}

if (
  !posts.size ||
  posts.size !== archive.length ||
  posts.size !== new Set(archive).size ||
  archive.some((url) => !posts.has(url))
)
  check(
    "blog/index.html",
    "archive must link to all published articles exactly once",
  );

const sitemaps = walk(root).filter((file) => /sitemap-\d+\.xml$/.test(file));
const index = parseXml(
  fs.readFileSync(path.join(root, "sitemap-index.xml"), "utf8"),
).sitemapindex;
const listed = new Set(array(index.sitemap).map((item) => item.loc));
const listedPosts = new Set();
if (!listed.size || listed.size !== sitemaps.length)
  check("sitemap-index.xml", "invalid sitemap index");
for (const file of sitemaps) {
  if (!listed.has(siteUrl(path.basename(file))))
    check(file, "not referenced by sitemap index");
  const xml = parseXml(fs.readFileSync(file, "utf8"));
  for (const { loc, lastmod } of array(xml.urlset.url)) {
    if (
      !loc.startsWith(SITE_URL) ||
      !loc.endsWith("/") ||
      loc.startsWith(siteUrl("/tags/"))
    )
      check(file, `invalid sitemap URL: ${loc}`);
    if (!posts.has(loc)) continue;
    if (
      listedPosts.has(loc) ||
      Date.parse(lastmod) !== Date.parse(posts.get(loc).data.dateModified)
    )
      check(file, `repeated post or mismatched lastmod: ${loc}`);
    listedPosts.add(loc);
  }
}
if (listedPosts.size !== posts.size)
  check("sitemap-index.xml", "some articles are missing");

const feed = checkFeed(
  fs.readFileSync(path.join(root, "rss.xml"), "utf8"),
  posts,
  archive,
);
failures.push(...feed.failures);

// A changed renderer can export a valid 1200x630 PNG while clipping the
// right and bottom content. Verify the actual pixels around all four edges.
for (const url of previews) {
  const file = path.join(root, decodeURIComponent(new URL(url).pathname));
  try {
    const image = sharp(file);
    const { width, height, format } = await image.metadata();
    if (format !== "png" || width !== 1200 || height !== 630)
      throw new Error("expected a 1200x630 PNG");
    const rgb = await image.removeAlpha().raw().toBuffer();
    let blank = true;
    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
        const i = (y * width + x) * 3;
        if (rgb[i] === rgb[0] && rgb[i + 1] === rgb[1] && rgb[i + 2] === rgb[2])
          continue;
        if (x < 16 || y < 16 || width - x < 16 || height - y < 16)
          throw new Error("clipped preview content");
        blank = false;
      }
    }
    if (blank) throw new Error("blank preview");
  } catch (error) {
    check(url, error.message);
  }
}
console.log(
  JSON.stringify(
    {
      summary: {
        files: pages.size,
        posts: posts.size,
        previews: previews.size,
        sitemapPosts: listedPosts.size,
        rss: feed.summary,
      },
      failureCount: failures.length,
      failures: failures.slice(0, 25),
    },
    null,
    2,
  ),
);
if (failures.length) process.exitCode = 1;
