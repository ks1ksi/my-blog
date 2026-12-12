import { parseFragment } from "parse5";
import { array, attrs, elements, parseXml, text } from "./site-output.mjs";
import { SITE_LOCALE, SITE_URL, RSS_ITEM_LIMIT } from "../src/config/site.mjs";

const RSS_MAX_BYTES = 10 * 1024 * 1024;
const invalidControl = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function readerText(node) {
  if (node.nodeName === "#text") return node.value;
  if (["style", "script", "noscript", "iframe"].includes(node.tagName))
    return "";
  if (
    node.tagName === "span" &&
    attrs(node).class?.split(" ").includes("katex")
  ) {
    const source = elements(node).find(
      (child) => child.tagName === "annotation",
    );
    if (source) return text(source);
  }
  return (node.childNodes ?? []).map(readerText).join("");
}

// Compare with the rendered article, preserving whitespace inside code. The
// reader may omit site styles and MathML, but must retain the source text.
export function articleSnapshot(root) {
  const nodes = elements(root);
  return {
    prose: readerText(root).replace(/\s+/g, " ").trim(),
    code: nodes.filter((node) => node.tagName === "pre").map(text),
    images: nodes
      .filter((node) => node.tagName === "img")
      .map((node) => attrs(node).alt),
  };
}

export function checkFeed(xml, posts, archive) {
  const failures = [];
  const fail = (message) =>
    failures.push({ file: "rss.xml", problems: [message] });
  const bytes = Buffer.byteLength(xml);
  if (bytes >= RSS_MAX_BYTES) fail("RSS feed is 10MB or larger");
  if (invalidControl.test(xml)) fail("invalid XML control characters");
  const { rss } = parseXml(xml);
  const channel = rss.channel;
  const self = channel["atom:link"];
  if (
    rss["@_version"] !== "2.0" ||
    !channel.title ||
    !channel.description ||
    channel.link !== SITE_URL ||
    channel.language !== SITE_LOCALE ||
    !Number.isFinite(Date.parse(channel.lastBuildDate)) ||
    self?.["@_href"] !== new URL("/rss.xml", SITE_URL).href ||
    self?.["@_rel"] !== "self" ||
    self?.["@_type"] !== "application/rss+xml" ||
    rss["@_xmlns:atom"] !== "http://www.w3.org/2005/Atom" ||
    rss["@_xmlns:content"] !== "http://purl.org/rss/1.0/modules/content/" ||
    rss["@_xmlns:dc"] !== "http://purl.org/dc/elements/1.1/"
  )
    fail("invalid RSS channel metadata");
  const items = array(channel.item);
  const links = items.map((item) => item.link);
  if (
    !items.length ||
    items.length !== Math.min(posts.size, RSS_ITEM_LIMIT) ||
    new Set(links).size !== links.length ||
    !same(links, archive.slice(0, RSS_ITEM_LIMIT))
  )
    fail(
      "expected the latest published articles in archive order without duplicates",
    );

  let resources = 0;
  let codeBlocks = 0;
  let pictures = 0;
  let lastDate = Infinity;
  for (const item of items) {
    const post = posts.get(item.link);
    if (
      !post ||
      !item.link.endsWith("/") ||
      item.guid?.["#text"] !== item.link ||
      item.guid?.["@_isPermaLink"] !== "true"
    ) {
      fail(`invalid article link or GUID: ${item.link}`);
      continue;
    }
    const stamp = Date.parse(item.pubDate);
    if (
      stamp !== Date.parse(post.data.datePublished) ||
      stamp > lastDate ||
      item.title !== post.data.headline ||
      item.description !== post.data.description ||
      item["dc:creator"] !== post.data.author.name ||
      !same(array(item.category), post.data.keywords ?? [])
    )
      fail(`mismatched article metadata: ${item.link}`);
    lastDate = stamp;
    const body = item["content:encoded"];
    if (typeof body !== "string" || !body.trim()) {
      fail(`missing full content: ${item.link}`);
      continue;
    }
    const fragment = parseFragment(body);
    const snapshot = articleSnapshot(fragment);
    for (const key of ["prose", "code", "images"]) {
      if (!same(snapshot[key], post.snapshot[key]))
        fail(`feed ${key} differs from article: ${item.link}`);
    }
    codeBlocks += snapshot.code.length;
    pictures += snapshot.images.length;
    // Inspect real attributes, never markup-like text inside a code example.
    for (const node of elements(fragment)) {
      if (
        ["script", "style", "iframe", "object", "embed"].includes(node.tagName)
      )
        fail(`unexpected ${node.tagName}: ${item.link}`);
      for (const { name, value } of node.attrs ?? []) {
        const urls =
          name === "srcset"
            ? [...value.matchAll(/(?:^|(?<=,))\s*(\S+)/g)].map(
                (match) => match[1],
              )
            : ["href", "src"].includes(name)
              ? [value]
              : [];
        for (const url of urls) {
          resources++;
          if (
            !URL.canParse(url) ||
            !/^(https?:\/\/|mailto:|tel:|data:image\/)/i.test(url)
          )
            fail(`relative or unsafe URL in ${item.link}: ${url}`);
        }
      }
    }
  }
  return {
    summary: { items: items.length, bytes, resources, codeBlocks, pictures },
    failures,
  };
}
