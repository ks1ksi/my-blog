// Run against a local production preview. Only dedicated code, table and
// math scrollers may contain lines that are wider than their viewport.
import { mkdir, writeFile } from "node:fs/promises";
import { chromium, firefox, webkit } from "@playwright/test";
import { walk } from "./site-output.mjs";
import path from "node:path";

const base = "http://127.0.0.1:4321";
const widths = [320, 390, 768, 1280];
const largeText = process.argv.includes("--large-text");
const routes = walk("dist")
  .filter((file) => file.endsWith(".html"))
  .map(
    (file) =>
      "/" +
      path
        .relative("dist", file)
        .split(path.sep)
        .join("/")
        .replace(/index\.html$/, ""),
  );
if (!routes.length)
  throw new Error("Build the site before running the layout audit");
const identity = await (await fetch(base + "/build-info.json")).json();
const problems = [];

async function checkWidth(browser, engine, width) {
  const phone = width < 600;
  const page = await browser.newPage({
    viewport: { width, height: phone ? 844 : 900 },
    deviceScaleFactor: width === 390 ? 2 : 1,
    locale: "ko-KR",
    isMobile: phone && engine !== "firefox",
    hasTouch: phone,
  });
  const fail = (message) =>
    problems.push({
      engine,
      width,
      path: decodeURI(new URL(page.url()).pathname),
      message,
    });
  page.on("pageerror", (error) => fail(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400 && !response.url().endsWith("/404.html"))
      fail(`HTTP ${response.status()} ${response.url()}`);
  });
  try {
    for (const route of routes) {
      try {
        await page.goto(base + route, { timeout: 20000 });
        const issues = await page.evaluate(async (largeText) => {
          const failures = [];
          const root = document.documentElement;
          if (largeText) {
            root.style.fontSize = "200%";
            for (const section of document.querySelectorAll(
              "details[data-year-details], details[data-table-of-contents]",
            ))
              section.open = true;
            if (getComputedStyle(root).fontSize !== "32px")
              failures.push("expected 200% text size");
          }
          await document.fonts.ready;
          if (root.scrollWidth > root.clientWidth + 1)
            failures.push(
              `document width ${root.scrollWidth} / ${root.clientWidth}`,
            );
          const nodes = document.querySelectorAll(
            "main *:not(:is(pre *, .katex *, table *, .katex-display *, [data-math-line] *)), .site-header, .header-inner, .site-footer",
          );
          for (const node of nodes) {
            const rect = node.getBoundingClientRect();
            if (!rect.width) continue;
            if (
              rect.right > innerWidth + 2 ||
              rect.left < -2 ||
              (node.scrollWidth > node.clientWidth + 2 &&
                getComputedStyle(node).display !== "inline" &&
                getComputedStyle(node).overflowX === "visible")
            ) {
              failures.push(
                `${node.tagName}.${String(node.className).slice(0, 35)} width ${node.scrollWidth} / ${node.clientWidth}`,
              );
              if (failures.length >= 5) break;
            }
          }
          for (const face of document.fonts)
            if (face.status === "error")
              failures.push(`failed font ${face.family}`);
          for (const image of document.images)
            if (image.complete && !image.naturalWidth)
              failures.push(`failed image ${image.currentSrc || image.src}`);
          for (const node of document.querySelectorAll(
            "main h1, .hero .river-scene, .tag-index a",
          )) {
            const rect = node.getBoundingClientRect();
            if (!rect.width || !rect.height)
              failures.push(
                `empty ${node.tagName}.${node.getAttribute("class")}`,
              );
          }
          return failures;
        }, largeText);
        issues.forEach(fail);
      } catch (error) {
        fail(`${route} ${error.message}`);
      }
    }
    console.log(`${engine} ${width}px checked ${routes.length} pages`);
  } finally {
    await page.close();
  }
}

for (const engine of [chromium, firefox, webkit]) {
  const browser = await engine.launch();
  try {
    await Promise.all(
      widths.map((width) => checkWidth(browser, engine.name(), width)),
    );
  } finally {
    await browser.close();
  }
}
const after = await (await fetch(base + "/build-info.json")).json();
if (JSON.stringify(after) !== JSON.stringify(identity))
  throw new Error("The preview changed during the layout audit");
const summary = {
  build: identity,
  engines: ["chromium", "firefox", "webkit"],
  widths,
  textScale: largeText ? 2 : 1,
  pages: routes.length,
  checks: 3 * widths.length * routes.length,
  problems,
};
await mkdir("render-audit", { recursive: true });
await writeFile(
  largeText ? "render-audit/layout-large.json" : "render-audit/layout.json",
  JSON.stringify(summary, null, 2),
);
console.log(
  JSON.stringify(
    {
      ...summary,
      problems: problems.slice(0, 10),
      failureCount: problems.length,
    },
    null,
    2,
  ),
);
if (problems.length) process.exitCode = 1;
