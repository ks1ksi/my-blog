import { describe, expect, it } from "vitest";
import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import { absolutizeRssHtml } from "./rss";

const site = new URL("https://ks1ksi.io/");

function attributes(html: string) {
  const node = parseFragment(html)
    .childNodes[0] as DefaultTreeAdapterTypes.Element;
  return Object.fromEntries(node.attrs.map(({ name, value }) => [name, value]));
}

describe("RSS resource URLs", () => {
  it("makes every responsive image candidate absolute, retaining sizes and descriptors", () => {
    const result = absolutizeRssHtml(
      '<img src="/_astro/photo.webp" sizes="100vw" srcset="/_astro/small.webp 384w, /_astro/large.webp 768w">',
      site,
    );
    expect(attributes(result)).toEqual({
      src: "https://ks1ksi.io/_astro/photo.webp",
      sizes: "100vw",
      srcset:
        "https://ks1ksi.io/_astro/small.webp 384w, https://ks1ksi.io/_astro/large.webp 768w",
    });
  });

  it.each([
    [
      "/small.webp 1x,/large.webp 2x",
      "https://ks1ksi.io/small.webp 1x,https://ks1ksi.io/large.webp 2x",
    ],
    [
      "/small.webp, /large.webp 2x",
      "https://ks1ksi.io/small.webp, https://ks1ksi.io/large.webp 2x",
    ],
    [
      "data:image/png;base64,/AAAA 1x, /large.webp 2x",
      "data:image/png;base64,/AAAA 1x, https://ks1ksi.io/large.webp 2x",
    ],
    [
      "https://cdn.example/small.webp 1x, /large.webp 2x",
      "https://cdn.example/small.webp 1x, https://ks1ksi.io/large.webp 2x",
    ],
    [
      "//cdn.example/small.webp 1x, /large.webp 2x",
      "//cdn.example/small.webp 1x, https://ks1ksi.io/large.webp 2x",
    ],
    [
      "/images/a,b.webp 1x, /large.webp 2x",
      "https://ks1ksi.io/images/a,b.webp 1x, https://ks1ksi.io/large.webp 2x",
    ],
  ])(
    "handles source candidates without corrupting URL commas: %s",
    (srcset, expected) => {
      const result = absolutizeRssHtml(`<source srcset='${srcset}'>`, site);
      expect(attributes(result).srcset).toBe(expected);
    },
  );

  it("preserves escaped query parameters and existing external links", () => {
    expect(
      attributes(
        absolutizeRssHtml('<a href="/blog/?a=1&amp;b=2">Post</a>', site),
      ).href,
    ).toBe("https://ks1ksi.io/blog/?a=1&b=2");
    for (const href of [
      "https://other.example/post/",
      "//other.example/post/",
      "#section",
      "mailto:me@example.com",
    ]) {
      expect(
        attributes(absolutizeRssHtml(`<a href='${href}'>Link</a>`, site)).href,
      ).toBe(href);
    }
  });

  it("does not rewrite URL-like text in an article's code example", () => {
    const html =
      '<pre><code>srcset="/small.webp 1x, /large.webp 2x"</code></pre>';
    expect(absolutizeRssHtml(html, site)).toBe(html);
  });
});

describe("full articles in feed readers", () => {
  const post = new URL("/blog/topic/", site);
  const feed = (body: string) => absolutizeRssHtml(body, site, post);

  it("resolves article fragments, relative links, and protocol-relative resources", () => {
    expect(feed('<a href="#목차">여기</a>')).toContain(
      post.href + "#%EB%AA%A9%EC%B0%A8",
    );
    expect(feed('<a href="../chapter/">next</a>')).toContain(
      site.href + "blog/chapter/",
    );
    expect(feed('<img src="//cdn.example/img.png">')).toContain(
      "https://cdn.example/img.png",
    );
  });

  it("preserves code, spacing and escapes while dropping CSS-only token markup", () => {
    const block =
      '<pre class="astro-code css-variables" data-language="cpp"><code><span class="line"><span style="color:var(--token)">  a &lt; 2;</span></span>\n// 한글\n</code></pre>';
    expect(feed(block)).toBe(
      '<pre><code class="language-cpp">  a &lt; 2;\n// 한글\n</code></pre>',
    );
    expect(feed(`<div class="copy-code-wrapper">${block}</div>`)).toBe(
      feed(block),
    );
  });

  it("presents one TeX expression without a duplicate visual or hidden formula", () => {
    const formula =
      '<span class="katex"><span class="katex-mathml"><math><semantics><mi>x</mi><annotation encoding="application/x-tex">x &lt; y</annotation></semantics></math></span><span class="katex-html">duplicate</span></span>';
    expect(feed(formula)).toBe(
      '<span><code class="language-math">x &lt; y</code></span>',
    );
  });

  it("omits page-only scripts and inline event handlers", () => {
    expect(
      feed('<script>ignored()</script><p onclick="ignored()">text</p>'),
    ).toBe("<p>text</p>");
  });
});
