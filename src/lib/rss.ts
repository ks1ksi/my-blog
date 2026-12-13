import {
  defaultTreeAdapter as adapter,
  html,
  parseFragment,
  serialize,
  type DefaultTreeAdapterTypes,
} from "parse5";

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

function textOf(node: Node): string {
  if (node.nodeName === "#text" && "value" in node) return node.value;
  return "childNodes" in node ? node.childNodes.map(textOf).join("") : "";
}

function texSource(node: Node): string {
  if (
    "tagName" in node &&
    node.tagName === "annotation" &&
    node.attrs.some(
      (attr) => attr.name === "encoding" && attr.value === "application/x-tex",
    )
  )
    return textOf(node);
  if ("childNodes" in node) {
    for (const child of node.childNodes) {
      const tex = texSource(child);
      if (tex) return tex;
    }
  }
  return "";
}

function code(text: string, language?: string) {
  const attrs = language
    ? [{ name: "class", value: `language-${language}` }]
    : [];
  const element = adapter.createElement("code", html.NS.HTML, attrs);
  adapter.insertText(element, text);
  return element;
}

function simplifyForReaders(node: Element) {
  const attrs = Object.fromEntries(
    node.attrs.map((attr) => [attr.name, attr.value]),
  );
  if (
    node.tagName === "pre" &&
    attrs.class?.split(/\s+/).includes("astro-code")
  ) {
    // Shiki's per-token colors use site CSS variables that readers cannot see.
    const plain = code(textOf(node), attrs["data-language"]);
    node.childNodes = [];
    node.attrs = [];
    adapter.appendChild(node, plain);
  } else if (attrs.class?.split(/\s+/).includes("katex")) {
    // Without KaTeX CSS a reader shows the formula, MathML and source at once.
    const tex = texSource(node);
    if (tex) {
      node.childNodes = [];
      node.attrs = [];
      adapter.appendChild(node, code(tex, "math"));
    }
  }
  node.attrs = node.attrs.filter(
    (attr) =>
      !attr.name.startsWith("data-") &&
      !attr.name.startsWith("on") &&
      !["style", "tabindex", "loading", "decoding", "fetchpriority"].includes(
        attr.name,
      ),
  );
  if (node.tagName === "img")
    node.attrs.push({ name: "style", value: "max-width:100%;height:auto" });
}

/** The single-article base also resolves fragments and relative links in feeds. */
export function absolutizeRssHtml(
  source: string,
  site: string | URL,
  postUrl?: URL,
) {
  const fragment = parseFragment(source);
  const absoluteUrl = (url: string) => {
    if (!postUrl && (!url.startsWith("/") || url.startsWith("//"))) return url;
    try {
      const target = new URL(url, postUrl ?? site);
      if (
        !["http:", "https:", "mailto:", "tel:"].includes(target.protocol) &&
        !url.startsWith("data:image/")
      )
        return "";
      return target.href;
    } catch {
      return "";
    }
  };

  function visit(node: Node) {
    if ("attrs" in node) {
      if (postUrl) simplifyForReaders(node);
      for (const attr of node.attrs) {
        if (attr.name === "href" || attr.name === "src") {
          attr.value = absoluteUrl(attr.value);
        } else if (attr.name === "srcset") {
          // Commas can be part of a URL as well as candidate separators.
          attr.value = attr.value.replace(
            /(?:^|(?<=,))(\s*)(\S+)/g,
            (_match, space: string, url: string) =>
              `${space}${absoluteUrl(url)}`,
          );
        }
      }
    }
    if ("childNodes" in node) {
      if (postUrl) {
        // The code toolbar is a site enhancement. Keep only the actual
        // preformatted block in the feed, including its language and spaces.
        node.childNodes = node.childNodes.map((child) => {
          if (
            "tagName" in child &&
            child.tagName === "div" &&
            child.attrs.some(
              (attr) =>
                attr.name === "class" && attr.value === "copy-code-wrapper",
            ) &&
            child.childNodes.length === 1 &&
            child.childNodes[0].nodeName === "pre"
          ) {
            const pre = child.childNodes[0];
            pre.parentNode = node;
            return pre;
          }
          return child;
        });
        node.childNodes = node.childNodes.filter(
          (child) =>
            ![
              "script",
              "style",
              "template",
              "iframe",
              "object",
              "embed",
            ].includes(child.nodeName) && child.nodeName !== "#comment",
        );
      }
      node.childNodes.forEach(visit);
    }
  }
  visit(fragment);
  return serialize(fragment);
}
