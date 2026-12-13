import { describe, expect, it } from "vitest";
import { unified } from "@astrojs/markdown-remark";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  rehypeArticleImages,
  rehypeCodeFrames,
  rehypeMathMetadata,
  rehypeReadableLinks,
} from "./markdown";

const processor = await unified({
  remarkPlugins: [remarkMath],
  rehypePlugins: [rehypeKatex, rehypeMathMetadata],
}).createRenderer({});

it("renders one stable frame per code block and leaves inline code alone", async () => {
  const renderer = await unified({
    rehypePlugins: [rehypeCodeFrames],
  }).createRenderer({});
  const { code } = await renderer.render(
    "`inline`\n\n```js\nlet a = 1;\n```\n\n> ```\n> 안녕\n> ```",
  );
  expect(code.match(/<div class="copy-code-wrapper"><pre/g)).toHaveLength(2);
  expect(code).toContain("<code>inline</code>");
  expect(code).toContain("안녕");
  expect(code).not.toContain("<button");
});

describe("math stylesheet metadata", () => {
  it("loads math styles for actual inline and display formulas", async () => {
    for (const source of ["$x^2$", "$$\n\\frac{1}{2}\n$$"]) {
      const result = await processor.render(source);
      expect(result.code).toContain('class="katex"');
      expect(result.metadata.frontmatter.hasMath).toBe(true);
      expect(result.metadata.frontmatter.earlyMath).toBe(true);
    }
  });
  it("keeps fonts for formulas below the introduction off the initial request queue", async () => {
    for (const intro of [
      "단락 ".repeat(160),
      "![photo](/photo.jpg)",
      "```sh\nls\n```",
    ]) {
      const result = await processor.render(`${intro}\n\n$x^2$`);
      expect(result.metadata.frontmatter.hasMath).toBe(true);
      expect(result.metadata.frontmatter.earlyMath).toBe(false);
    }
  });
  it("gives a standalone formula its own scroll area without swallowing adjacent prose", async () => {
    const single = await processor.render("$a = b + c$");
    expect(single.code).toContain("data-math-line");
    expect(single.code).toContain('tabindex="0"');
    for (const source of ["$n$개", "길이는 $n$", "$x$와 $y$"]) {
      const result = await processor.render(source);
      expect(result.code).not.toContain("data-math-line");
    }
  });
  it("does not load math styles for code or ordinary prose", async () => {
    for (const source of [
      "An ordinary paragraph.",
      "`$HOME`",
      "```sh\necho $HOME\n```",
      "It costs $5.",
    ]) {
      const result = await processor.render(source);
      expect(result.metadata.frontmatter.hasMath).toBe(false);
    }
  });
});

describe("article image loading", () => {
  const images = unified({
    rehypePlugins: [rehypeArticleImages],
  }).createRenderer({});
  async function imageOptions(source: string) {
    const result = await (
      await images
    ).render(source, {
      fileURL: new URL("./fixture.md", import.meta.url),
    });
    return [...result.code.matchAll(/__ASTRO_IMAGE_="([^"]+)"/g)].map((match) =>
      JSON.parse(
        match[1]
          .replaceAll("&#x22;", '"')
          .replaceAll("&quot;", '"')
          .replaceAll("&amp;", "&"),
      ),
    );
  }

  it("makes a lead image eager and supplies article sizes, without prioritizing later images", async () => {
    const [lead, later] = await imageOptions(
      "Short intro.\n\n## Heading\n\n![Lead](./lead.png)\n\n![Later](./later.png)",
    );
    expect(lead).toMatchObject({
      src: "./lead.png",
      loading: "eager",
      fetchpriority: "high",
    });
    expect(lead.sizes).toContain("(min-width: 64rem) 48rem");
    expect(lead.quality).toBeUndefined();
    expect(later.loading).toBeUndefined();
    expect(later.fetchpriority).toBeUndefined();
  });

  it("compresses only the lead JPEG and preserves its responsive sizing", async () => {
    const [lead, later] = await imageOptions(
      "![Cover](./photo.jpeg)\n\n![Details](./other.jpg)",
    );
    expect(lead.quality).toBe(75);
    expect(lead.sizes).toContain("calc(100vw - 2rem)");
    expect(later.quality).toBeUndefined();
  });

  it("keeps images below long prose or a code block lazy", async () => {
    for (const prefix of [
      "A paragraph of article text. ".repeat(20),
      "```js\nconsole.log('example');\n```",
    ]) {
      const [image] = await imageOptions(
        `${prefix}\n\n![Diagram](./diagram.png)`,
      );
      expect(image.loading).toBeUndefined();
      expect(image.fetchpriority).toBeUndefined();
    }
  });

  it("does not transform public or remote images", async () => {
    const result = await (
      await images
    ).render(
      "![Public](/image.png)\n\n![Remote](https://example.com/image.png)",
    );
    expect(result.code).not.toContain('fetchpriority="high"');
    expect(result.code).not.toContain("calc(100vw");
  });
});

describe("pasted links", () => {
  it("keeps destinations and deliberate labels unchanged while displaying Hangul paths", async () => {
    const render = await unified({
      rehypePlugins: [rehypeReadableLinks],
    }).createRenderer({});
    const url = "https://example.org/%ED%95%9C%EA%B8%80/%20?value=%26";
    const result = await render.render(`<${url}> [직접 쓴 이름](${url})`);
    expect(result.code).toContain(`href="${url}"`);
    expect(result.code).toContain(
      ">https://example.org/한글/%20?value=%26</a>",
    );
    expect(result.code).toContain(">직접 쓴 이름</a>");
  });
});
