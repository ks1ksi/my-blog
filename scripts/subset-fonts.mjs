import {
  readFile,
  readdir,
  writeFile,
  copyFile,
  mkdir,
} from "node:fs/promises";
import { resolve, join, relative, sep, basename } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import subsetFont from "subset-font";
import fontverter from "fontverter";
import { create as readFont } from "fontkitten";
import { parse } from "parse5";
import { pageAssets, staticImports } from "./page-assets.mjs";
import { readFontCache, writeFontCache } from "./font-cache.mjs";
import {
  UI_FEATURES,
  addFontMarkup,
  documentCharacters,
  pageOnlyCharacters,
  renameFont,
  uiFontMarkup,
} from "./font-subset-utils.mjs";

const root = resolve(process.argv[2] ?? "dist");
const require = createRequire(import.meta.url);
const packageRoot = resolve(require.resolve("pretendard/package.json"), "..");
const source = await readFile(
  join(packageRoot, "dist/web/variable/woff2/PretendardVariable.woff2"),
);
const original = readFont(source);
// System emoji and other scripts may lie outside Pretendard's repertoire.
// Never claim their code points in CSS or drop a required Hangul syllable.
function supportedCharacters(text) {
  return [...text]
    .filter((char) => {
      if (original.hasGlyphForCodePoint(char.codePointAt(0))) return true;
      if (/\p{Script=Hangul}/u.test(char))
        throw new Error("Missing Korean glyph: " + char);
      return false;
    })
    .join("");
}
const { font, nameIds } = renameFont(await fontverter.convert(source, "sfnt"));
const sourceHash = createHash("sha256")
  .update(font)
  .update(await readFile(new URL("./font-subset-utils.mjs", import.meta.url)))
  .update(await readFile(new URL("./subset-fonts.mjs", import.meta.url)))
  .update(await readFile(new URL("./font-cache.mjs", import.meta.url)))
  .update(await readFile(new URL("../package-lock.json", import.meta.url)))
  .update(require("subset-font/package.json").version)
  .update(require("fontverter/package.json").version)
  .digest("hex");
const cache = new Map();
const cacheDir = resolve("node_modules/.astro/page-fonts");
await mkdir(cacheDir, { recursive: true });
async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? walk(join(dir, entry.name))
          : [join(dir, entry.name)],
      ),
    )
  ).flat();
}
async function writeAsset(name, output) {
  const hash = createHash("sha256").update(output).digest("hex").slice(0, 16);
  const href = `/_astro/${name}-${hash}.woff2`;
  await writeFile(join(root, href), output);
  return href;
}

// Code uses font-variant-ligatures: none. Keep the whole Latin character
// set and its metrics but omit unused programming ligatures and alternates.
async function codeFont(file) {
  const raw = await readFile(file);
  const face = readFont(raw);
  const points = face.characterSet.filter((point) =>
    face.hasGlyphForCodePoint(point),
  );
  const output = await subsetFont(raw, String.fromCodePoint(...points), {
    targetFormat: "woff2",
    // Dropping PostScript glyph names changes rasterization on macOS
    // even when the outlines and advance widths match.
    glyphNames: true,
    notdefOutline: true,
    keepFeatures: ["ccmp", "locl", "rlig", "mark", "mkmk", "kern"],
    preserveNameIds: Array.from({ length: 26 }, (_, id) => id),
  });
  const decoded = readFont(output);
  for (const point of points) {
    const expected = face.glyphForCodePoint(point);
    const glyph = decoded.glyphForCodePoint(point);
    if (
      !decoded.hasGlyphForCodePoint(point) ||
      glyph.advanceWidth !== expected.advanceWidth ||
      glyph.name !== expected.name
    )
      throw new Error(`Invalid code font glyph U+${point.toString(16)}`);
  }
  const pkg = resolve(
    require.resolve("@fontsource/jetbrains-mono/package.json"),
    "..",
  );
  await copyFile(
    join(pkg, "LICENSE"),
    join(root, "_astro/jetbrains-mono-OFL.txt"),
  );
  const href = await writeAsset("jetbrains-mono-code", output);
  console.log(
    `Code font: ${points.length} characters, ${raw.length} → ${output.length} bytes`,
  );
  return href;
}

async function subset(characters, name, keepFeatures) {
  const hash = createHash("sha256")
    .update(sourceHash)
    .update(name)
    .update(keepFeatures?.join("") ?? "*")
    .update(characters)
    .digest("hex")
    .slice(0, 16);
  if (!cache.has(hash)) {
    const cacheFile = join(cacheDir, `${hash}.woff2`);
    let output = await readFontCache(cacheFile);
    if (!output) {
      output = await subsetFont(font, characters, {
        targetFormat: "woff2",
        preserveNameIds: nameIds,
        keepFeatures,
      });
      await writeFontCache(cacheFile, output);
    }
    const decoded = readFont(output);
    for (const char of characters) {
      if (!decoded.hasGlyphForCodePoint(char.codePointAt(0))) {
        throw new Error(
          `Missing glyph U+${char.codePointAt(0).toString(16)} in ${cacheFile}`,
        );
      }
    }
    const href = await writeAsset(name, output);
    cache.set(hash, { href, bytes: output.length });
  }
  return cache.get(hash).href;
}
const files = await walk(root);
const mono = files.find((file) =>
  /^jetbrains-mono-latin-400-normal\.[\w-]+\.woff2$/.test(basename(file)),
);
if (!mono) throw new Error("Missing JetBrains Mono Latin build asset");
const monoSource = "/" + relative(root, mono).split(sep).join("/");
const monoHref = await codeFont(mono);
const pages = files.filter((file) => file.endsWith(".html"));
const documents = new Map();
const shared = new Set();
const modules = new Map();
// Dialog feedback, loading states and error messages aren't in the HTML.
// Derive their Hangul from the actual browser bundles, including lazy chunks.
for (const file of files.filter(
  (file) => file.startsWith(join(root, "_astro")) && file.endsWith(".js"),
)) {
  const script = await readFile(file, "utf8");
  const url = "/" + relative(root, file).split(sep).join("/");
  modules.set(url, staticImports(url, script));
  const text = (script.match(/\p{Script=Hangul}+/gu) ?? []).join("");
  for (const char of supportedCharacters(text)) shared.add(char);
}
for (const file of pages) {
  const html = (await readFile(file, "utf8")).replaceAll(monoSource, monoHref);
  if (html.includes("data-page-font"))
    throw new Error(`Page was already subset: ${file}`);
  const document = parse(html);
  const chars = documentCharacters(document);
  documents.set(file, {
    html,
    content: supportedCharacters(chars.content),
    assets: pageAssets(document, modules),
  });
  for (const char of supportedCharacters(chars.shared)) shared.add(char);
}
const uiText = [...shared]
  .sort((a, b) => a.codePointAt(0) - b.codePointAt(0))
  .join("");
const uiHref = await subset(uiText, "seungil-sans-ui", UI_FEATURES);
const uiMarkup = uiFontMarkup(uiHref, uiText);
for (const [file, { html, content, assets }] of documents) {
  const chars = pageOnlyCharacters(content, shared);
  const href = chars ? await subset(chars, "seungil-sans") : undefined;
  await writeFile(
    file,
    addFontMarkup(html, uiHref, uiMarkup, href, chars, assets),
  );
}
await copyFile(
  join(packageRoot, "dist/LICENSE.txt"),
  join(root, "_astro/pretendard-OFL.txt"),
);
console.log(
  `Page fonts: ${pages.length} pages, ${cache.size} unique variable subsets (including the shared UI subset), ${[...cache.values()].reduce((sum, entry) => sum + entry.bytes, 0)} bytes total. Original font faces remain available for dynamic text.`,
);
