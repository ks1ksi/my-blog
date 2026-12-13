import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import fontverter from "fontverter";
import subsetFont from "subset-font";
import {
  UI_FEATURES,
  addFontMarkup,
  documentCharacters,
  pageOnlyCharacters,
  renameFont,
  subsetMarkup,
  uiFontMarkup,
  unicodeRange,
} from "../../scripts/font-subset-utils.mjs";

function tables(font) {
  const result = new Map();
  for (let i = 0; i < font.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    const start = font.readUInt32BE(at + 8);
    result.set(
      font.toString("ascii", at, at + 4),
      font.subarray(start, start + font.readUInt32BE(at + 12)),
    );
  }
  return result;
}

function layoutTags(table) {
  const offset = table.readUInt16BE(6);
  const count = table.readUInt16BE(offset);
  return Array.from({ length: count }, (_, index) => {
    const start = offset + 2 + index * 6;
    return table.toString("ascii", start, start + 4);
  });
}

function names(font) {
  const table = tables(font).get("name");
  const result = new Map();
  for (let i = 0; i < table.readUInt16BE(2); i++) {
    const at = 6 + i * 12;
    const id = table.readUInt16BE(at + 6);
    const start = table.readUInt16BE(4) + table.readUInt16BE(at + 10);
    const value = Buffer.from(
      table.subarray(start, start + table.readUInt16BE(at + 8)),
    );
    const platform = table.readUInt16BE(at);
    const text =
      platform === 0 || platform === 3
        ? value.swap16().toString("utf16le")
        : value.toString("latin1");
    result.set(id, [...(result.get(id) ?? []), text]);
  }
  return result;
}

describe("font coverage and delivery", () => {
  it("covers Korean code, alt text, templates and collapsed content", () => {
    const { content, shared } = documentCharacters(
      '<html><head><title>無</title></head><body><p>회고 &amp; 한글 😀</p><details><summary>목차</summary>숨김</details><template>댓글</template><script>私</script><style>密</style><pre>각</pre><code>륨</code><img alt="구름"><span class="katex">數</span></body></html>',
    );
    for (const char of "회고&한글😀목차숨김댓글각륨구름")
      expect(content).toContain(char);
    for (const char of "無私密數") expect(content).not.toContain(char);
    for (const char of "0AZaz•− ") expect(shared).toContain(char);
    expect(new Set(content).size).toBe([...content].length);
  });

  it("shares header, footer, search and Latin glyphs but keeps page Korean separate", () => {
    const { shared, content } = documentCharacters(
      '<body><header class="site-header"><a>k. Seungil Kim</a><nav><a>글</a><a>태그</a><svg><title>숨</title></svg></nav><div popover><span>다크 모드</span></div></header><main>본문 글 A</main><footer class="site-footer">위로</footer><dialog id="search-dialog"><input placeholder="검색"></dialog></body>',
    );
    for (const char of "k.SeungilKim글태그다크모드위로검색")
      expect(shared).toContain(char);
    for (const char of "숨본문") expect(shared).not.toContain(char);
    expect(pageOnlyCharacters(content, new Set(shared))).toBe("문본");
  });

  it("compacts ranges without claiming missing characters", () => {
    expect(unicodeRange("caa😀bdg")).toBe("U+61-64,U+67,U+1f600");
  });

  it("preloads each face before inline styles and keeps the shared declaration stable", () => {
    const html =
      '<head><meta name="viewport" content="width=device-width"><style>body{color:red}</style></head>';
    const ui = uiFontMarkup("/ui.woff2", "글태그");
    for (const path of ["/a.woff2", "/b.woff2"]) {
      const markup = addFontMarkup(html, "/ui.woff2", ui, path, "가나다");
      expect(markup).toContain(ui);
      expect(markup.match(/as="font"/g)).toHaveLength(2);
      expect(markup.match(/crossorigin/g)).toHaveLength(2);
      expect(markup.indexOf(path)).toBeLessThan(markup.indexOf("<style>"));
      expect(markup.match(/font-weight:45 920/g)).toHaveLength(2);
      expect(markup.match(/font-display:swap/g)).toHaveLength(2);
      expect(markup).toContain("unicode-range:U+ac00,U+b098,U+b2e4");
      expect(markup).toContain("unicode-range:U+adf8,U+ae00,U+d0dc}");
    }
    const onlyShared = addFontMarkup(html, "/ui.woff2", ui, undefined, "");
    expect(onlyShared.match(/as="font"/g)).toHaveLength(1);
    expect(onlyShared).not.toContain("data-page-font");
    expect(subsetMarkup("/_astro/example.woff2", "한글")).toContain(
      '--font-page:"Seungil Sans example"',
    );
  });
});

describe("font subsetting preserves type design and attribution", () => {
  it("renames reserved identity only, retains the other SFNT tables and embeds license metadata", async () => {
    const original = await fontverter.convert(
      readFileSync(
        new URL(
          "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
          import.meta.url,
        ),
      ),
      "sfnt",
    );
    const renamed = renameFont(original);
    const before = tables(original);
    const after = tables(renamed.font);
    for (const [tag, bytes] of before) {
      if (tag === "name" || tag === "head") continue;
      // Compare every byte natively: generic deep equality walks millions of
      // Buffer entries and can exceed the test budget on hosting builders.
      expect(after.get(tag)?.equals(bytes), `${tag} table bytes`).toBe(true);
    }
    expect(names(renamed.font).get(1)).toContain("Seungil Sans");
    for (const [id, values] of names(renamed.font)) {
      if ([1, 3, 4, 6, 16, 21, 25].includes(id) || id >= 256)
        expect(values.join(" "), `font identity ${id}`).not.toContain(
          "Pretendard",
        );
    }
    for (const id of [0, 7, 8, 9, 11, 12, 13, 14])
      expect(names(renamed.font).get(id), `name ${id}`).toEqual(
        names(original).get(id),
      );
    const subset = await subsetFont(
      renamed.font,
      "AV Seungil 김승일 회고 0123456789",
      {
        targetFormat: "woff2",
        preserveNameIds: renamed.nameIds,
        keepFeatures: UI_FEATURES,
      },
    );
    const sfnt = await fontverter.convert(subset, "sfnt");
    const ui = tables(sfnt);
    expect(ui.get("fvar")).toEqual(after.get("fvar"));
    expect(layoutTags(ui.get("GPOS"))).toContain("kern");
    const alternates = layoutTags(ui.get("GSUB"));
    expect(alternates).toContain("tnum");
    expect(alternates).not.toContain("aalt");
    expect(names(sfnt).get(13)?.join(" ")).toContain("SIL Open Font License");
    expect(names(sfnt).get(1)).toContain("Seungil Sans");
    expect(subset.length).toBeLessThan(original.length);
  }, 30000);
});
