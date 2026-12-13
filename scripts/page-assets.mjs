import { posix } from "node:path";
import { parseSync } from "vite";
import { attrs, elements } from "./site-output.mjs";

// Follow only static imports in the files actually emitted by Astro. Search
// and other import() targets must remain lazy even on a fast connection.
export function staticImports(file, source) {
  const { module, errors } = parseSync(file, source);
  if (errors.length)
    throw new Error(`Cannot inspect ${file}: ${errors[0].message}`);
  const dependencies = [
    ...module.staticImports,
    ...module.staticExports.flatMap((item) => item.entries),
  ];
  return dependencies
    .map((item) => item.moduleRequest?.value)
    .filter((id) => id?.startsWith("./") || id?.startsWith("../"))
    .map((id) => posix.join(posix.dirname(file), id));
}

export function pageAssets(document, modules) {
  const requested = new Set();
  const sizes = new Set();
  const entries = [];
  for (const node of elements(document)) {
    if (node.tagName === "link") {
      const { rel, href } = attrs(node);
      if (rel === "modulepreload") requested.add(href);
    } else if (node.tagName === "script") {
      const { type, src } = attrs(node);
      if (type === "module" && modules.has(src)) {
        entries.push(src);
        requested.add(src);
      }
    } else if (node.tagName === "img") {
      const image = attrs(node);
      if (image["data-astro-image"] !== "constrained" || !image.srcset)
        continue;
      const { width, height } = image;
      if (!/^[1-9]\d*$/.test(width) || !/^[1-9]\d*$/.test(height)) continue;
      // The browser may replace the intrinsic ratio with a rounded srcset
      // candidate's ratio at decode time. Reserve the same box across DPRs.
      sizes.add(
        `:where(img[data-astro-image="constrained"][width="${width}"][height="${height}"]){aspect-ratio:${width}/${height}}`,
      );
    }
  }

  let preloads = "";
  for (const entry of entries) {
    for (const dependency of modules.get(entry)) {
      if (!modules.has(dependency) || requested.has(dependency)) continue;
      requested.add(dependency);
      entries.push(dependency);
      preloads += `<link rel="modulepreload" href="${encodeURI(dependency)}">`;
    }
  }
  const styles = sizes.size
    ? `<style data-image-ratios>${[...sizes].join("")}</style>`
    : "";
  return { preloads, styles };
}
