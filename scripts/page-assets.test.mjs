import { describe, expect, it } from "vitest";
import { parse } from "parse5";
import { pageAssets, staticImports } from "./page-assets.mjs";

describe("page asset discovery", () => {
  it("preloads only static dependencies of this page, including re-exports", () => {
    const graph = new Map();
    for (const [file, source] of Object.entries({
      "page.js": 'import "./dialog.js"; import("./search.js");',
      "article.js": 'import "./dialog.js"; import "./comments.js";',
      "dialog.js": 'export * from "./shared.js";',
      "shared.js": 'import "./page.js";',
      "search.js": "",
      "comments.js": "",
    })) {
      const url = "/_astro/" + file;
      graph.set(url, staticImports(url, source));
    }
    const doc = parse(`
      <script type="module" src="/_astro/page.js"></script>
      <template><script type="module" src="/_astro/article.js"></script></template>
    `);
    const { preloads } = pageAssets(doc, graph);
    expect(preloads).toBe(
      '<link rel="modulepreload" href="/_astro/dialog.js">' +
        '<link rel="modulepreload" href="/_astro/shared.js">',
    );
  });

  it("does not duplicate shared, already preloaded, or external modules", () => {
    const doc = parse(`
      <link rel="modulepreload" href="/cache.js">
      <script type="module" src="/a.js"></script>
      <script type="module" src="/b.js"></script>
    `);
    const graph = new Map([
      ["/a.js", ["/b.js", "/cache.js", "/shared.js"]],
      ["/b.js", ["/shared.js", "https://example.org/other.js"]],
      ["/cache.js", []],
      ["/shared.js", []],
    ]);
    expect(pageAssets(doc, graph).preloads).toBe(
      '<link rel="modulepreload" href="/shared.js">',
    );
  });

  it("reserves each responsive image ratio once and skips nonnumeric dimensions", () => {
    const image =
      '<img data-astro-image="constrained" width="1356" height="549" srcset="small.webp 768w">';
    const { styles } = pageAssets(
      parse(
        image +
          image +
          image.replace("549", "auto") +
          image.replace("1356", "0"),
      ),
      new Map(),
    );
    expect(styles.match(/aspect-ratio:/g)).toHaveLength(1);
    expect(styles).toContain("aspect-ratio:1356/549");
    expect(
      pageAssets(parse("<img width=10 height=10>"), new Map()).styles,
    ).toBe("");
  });
});
