import type { Root } from "hast";
import type { VFile } from "vfile";
import { SKIP, visit } from "unist-util-visit";

// Match Container's article width (52rem) and its responsive horizontal padding.
const ARTICLE_IMAGE_SIZES =
  "(min-width: 64rem) 48rem, (min-width: 52rem) 49rem, (min-width: 40rem) calc(100vw - 3rem), calc(100vw - 2rem)";

// Keep the painted <pre> in its original parent. Moving it after the first
// paint can restart LCP and disconnect the reader's selection or focus.
export function rehypeCodeFrames() {
  return (tree: Root) => {
    visit(tree, "element", (node, index, parent) => {
      if (node.tagName !== "pre" || !parent || index === undefined) return;
      parent.children[index] = {
        type: "element",
        tagName: "div",
        properties: { className: ["copy-code-wrapper"] },
        children: [node],
      };
      return SKIP;
    });
  };
}

// A pasted link should display its Korean path while retaining the encoded
// destination. Leave user-provided labels, query parameters and code intact.
export function rehypeReadableLinks() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName !== "a" || node.children.length !== 1) return;
      const label = node.children[0];
      if (
        label.type !== "text" ||
        label.value !== node.properties.href ||
        !/^https?:\/\//i.test(label.value)
      )
        return;
      label.value = label.value.replace(/(?:%[a-f0-9]{2})+/gi, (part) => {
        try {
          const decoded = decodeURIComponent(part);
          return /^[가-힣ㄱ-ㅎㅏ-ㅣᄀ-ᇿ]+$/u.test(decoded) ? decoded : part;
        } catch {
          return part;
        }
      });
    });
  };
}

export function rehypeArticleImages() {
  return (tree: Root, file: VFile) => {
    let precedingText = 0;
    let firstImage = true;
    let largeBlock = false;

    visit(tree, (node) => {
      if (node.type === "text") precedingText += node.value.trim().length;
      if (node.type !== "element") return;
      if (["pre", "table", "ul", "ol", "blockquote"].includes(node.tagName)) {
        largeBlock = true;
      }
      if (node.tagName !== "img") return;

      file.data.astro ??= {};
      file.data.astro.frontmatter ??= {};
      file.data.astro.frontmatter.hasImages = true;
      const earlyImage = firstImage && precedingText < 150 && !largeBlock;
      firstImage = false;
      // Leave public and remote images alone; Astro transforms imported local images.
      const src = node.properties.src;
      if (typeof src !== "string" || !src.startsWith(".")) return;

      // Explicit dimensions (including Obsidian embeds) keep Astro's own sizing.
      if (!node.properties.width) node.properties.sizes ??= ARTICLE_IMAGE_SIZES;
      // A lead image should be discoverable immediately, while later images stay lazy.
      if (earlyImage) {
        node.properties.loading ??= "eager";
        node.properties.fetchpriority ??= "high";
        // Keep all responsive widths and full-size zoom. Trim the WebP
        // transfer of lead JPEGs without recompressing PNG diagrams further.
        if (/\.jpe?g$/i.test(src)) node.properties.quality ??= 75;
      }
    });
  };
}

// Use rendered math, not dollar signs in prose or code, to decide which pages need KaTeX CSS.
export function rehypeMathMetadata() {
  return (tree: Root, file: VFile) => {
    let hasMath = false;
    let earlyMath = false;
    let precedingText = 0;
    let largeBlock = false;
    visit(tree, (node, _index, parent) => {
      if (!hasMath && node.type === "text")
        precedingText += node.value.trim().length;
      if (node.type !== "element") return;
      if (["img", "pre", "table"].includes(node.tagName)) largeBlock = true;
      if (
        node.properties.className instanceof Array &&
        node.properties.className.includes("katex")
      ) {
        if (!hasMath) earlyMath = !largeBlock && precedingText < 300;
        hasMath = true;
        // An inline formula on its own line may contain an unbreakable term.
        // Inspect text siblings too, so a paragraph with prose keeps wrapping.
        if (
          parent?.type === "element" &&
          parent.tagName === "p" &&
          parent.children.every(
            (child) =>
              child === node || (child.type === "text" && !child.value.trim()),
          )
        ) {
          parent.properties.dataMathLine = "";
          parent.properties.tabIndex = 0;
        }
        return SKIP;
      }
    });
    file.data.astro ??= {};
    file.data.astro.frontmatter ??= {};
    file.data.astro.frontmatter.hasMath = hasMath;
    file.data.astro.frontmatter.earlyMath = earlyMath;
  };
}
