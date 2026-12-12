import { expect, test } from "@playwright/test";

const ARTICLE = "/blog/ostep-33-event-based-concurrency/";

test("a missing Korean subset recovers with local unicode ranges", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let aborted = 0;
  await page.route(/\/seungil-sans-[0-9a-f]{16}\.woff2/, (route) => {
    aborted++;
    return route.abort("failed");
  });
  await page.goto(ARTICLE);
  await expect.poll(() => aborted).toBeGreaterThan(0);
  await expect(page.locator("#search-font-styles")).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() =>
        [...document.fonts].some(
          (face) =>
            face.family.includes("Pretendard Variable") &&
            face.status === "loaded",
        ),
      ),
    )
    .toBe(true);
  await expect(page.locator(".article-title")).toBeVisible();
  await page.locator(".site-brand").click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator("h1")).toHaveText("Seungil Kim");
  expect(errors).toEqual([]);
});

test("CSS-only font loading survives a WebView without the FontFace constructor", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    Object.defineProperty(window, "FontFace", {
      value: undefined,
      configurable: true,
    }),
  );
  await page.goto("/");
  await page.locator(".post-link").first().click();
  await expect(page.locator(".article-title")).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        await document.fonts.ready;
        const family = getComputedStyle(document.documentElement)
          .getPropertyValue("--font-page")
          .replace(/["']/g, "")
          .trim();
        return [...document.fonts].some(
          (face) => face.family.includes(family) && face.status === "loaded",
        );
      }),
    )
    .toBe(true);
  await expect(page.locator("#search-font-styles")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Korean code comments and Latin tokens render with the bundled fonts", async ({
  page,
  browserName,
}) => {
  await page.goto(ARTICLE);
  await page.evaluate(() => document.fonts.ready);
  const comment = page
    .locator("article pre code span")
    .filter({ hasText: "여러 개의 소켓" })
    .last();
  await expect(comment).toBeVisible();
  const fonts = await page.evaluate(() =>
    [...document.fonts]
      .filter((face) => face.status === "loaded")
      .map((face) => face.family),
  );
  expect(fonts.some((font) => font.includes("JetBrains Mono"))).toBe(true);
  expect(fonts.some((font) => font.includes("Seungil Sans UI"))).toBe(true);
  await expect(page.locator("#search-font-styles")).toHaveCount(0);
  if (browserName === "chromium") {
    // The computed CSS stack alone doesn't prove which glyphs got painted.
    await comment.evaluate((node) => node.setAttribute("data-font-test", ""));
    const session = await page.context().newCDPSession(page);
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: "[data-font-test]",
    });
    const { fonts: painted } = await session.send(
      "CSS.getPlatformFontsForNode",
      { nodeId },
    );
    expect(painted.length).toBeGreaterThan(1);
    expect(painted.every((font) => font.isCustomFont)).toBe(true);
    expect(
      painted.some((font) => font.familyName.includes("JetBrains Mono")),
    ).toBe(true);
    expect(painted.some((font) => font.familyName.includes("Seungil"))).toBe(
      true,
    );
    await session.detach();
  }
});
