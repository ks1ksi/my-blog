import { SEARCH_BUTTON } from "./controls";
import { expect, test, type Page } from "@playwright/test";
import { openWithLargeText } from "./large-text";

async function openSearch(page: Page) {
  await page.locator(SEARCH_BUTTON).click();
  const input = page.locator("#search input[type='text']");
  await expect(input).toBeFocused();
  await input.fill("OSTEP");
  await expect(page.locator(".search-result").first()).toBeVisible();
  return input;
}

async function expectControlsInside(page: Page, top: number, bottom: number) {
  for (const selector of ["#search-close", "#search input[type='text']"]) {
    const bounds = await page.locator(selector).boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.y).toBeGreaterThanOrEqual(top);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(bottom);
  }
}

async function expectScrollableResults(page: Page) {
  const input = page.locator("#search input[type='text']");
  const before = await input.boundingBox();
  const drawer = page.locator("#search .search-drawer");
  await expect
    .poll(() =>
      drawer.evaluate((node) => node.scrollHeight > node.clientHeight),
    )
    .toBe(true);
  await drawer.evaluate((node) => (node.scrollTop = 100));
  expect(await drawer.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  expect(await input.boundingBox()).toEqual(before);
  expect(
    await page.locator("#search-dialog").evaluate((node) => node.scrollTop),
  ).toBe(0);
}

test.beforeEach(async ({ page }) => {
  await page.route("https://giscus.app/**", (route) => route.abort());
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 390, height: 300 },
]) {
  test(`search stays above results at ${viewport.width}×${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await openSearch(page);
    const bounds = await page.locator("#search-dialog").boundingBox();
    expect(bounds!.y).toBeGreaterThanOrEqual(16);
    expect(bounds!.y).toBeLessThanOrEqual(32);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(
      viewport.height - 15,
    );
    await expectControlsInside(page, 16, viewport.height - 16);
    await expectScrollableResults(page);
    await page.locator("#search-close").click();
    await expect(page.locator("#search-dialog")).not.toBeVisible();
    await expect(page.locator(SEARCH_BUTTON)).toBeFocused();
  });
}

test("search follows a resized/panned visual viewport and cleans up on navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // Headless engines do not open a physical phone keyboard. Simulate its
  // visual-viewport events while deliberately keeping the layout viewport tall.
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), {
      height: 844,
      offsetTop: 0,
      width: 390,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", { value: viewport });
  });
  await page.goto("/");
  await openSearch(page);
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { height: 300, offsetTop: 120 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("#search-dialog")).toHaveCSS("top", "136px");
  await expectControlsInside(page, 136, 404);
  await expectScrollableResults(page);
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { offsetTop: 160 });
    window.visualViewport!.dispatchEvent(new Event("scroll"));
  });
  await expect(page.locator("#search-dialog")).toHaveCSS("top", "176px");
  await expectControlsInside(page, 176, 444);
  await page.locator("#search-close").click();
  await expect(page.locator(SEARCH_BUTTON)).toBeFocused();
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { height: 844, offsetTop: 0 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  expect(
    await page.locator("#search-dialog").evaluate((node) => node.style.cssText),
  ).toBe("");

  await openSearch(page);
  await page.locator(".search-result").first().click();
  await expect(page).toHaveURL(/\/blog\/[^/]+\/$/);
  await expect(page.locator("#search-dialog")).not.toBeVisible();
  expect(
    await page.locator("#search-dialog").evaluate((node) => node.style.cssText),
  ).toBe("");
  await openSearch(page);
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { height: 280, offsetTop: 60 });
    window.visualViewport!.dispatchEvent(new Event("resize"));
  });
  await expect(page.locator("#search-dialog")).toHaveCSS("top", "76px");
  await expectControlsInside(page, 76, 324);
  await page.locator("#search-close").click();
  await expect(page.locator(SEARCH_BUTTON)).toBeFocused();
});

test("search has a constrained CSS fallback without VisualViewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 320 });
  await page.addInitScript(() => {
    Object.defineProperty(window, "visualViewport", { value: undefined });
  });
  await page.goto("/");
  await openSearch(page);
  await expectControlsInside(page, 16, 304);
  await expectScrollableResults(page);
  await page.setViewportSize({ width: 320, height: 188 });
  await expect(page.locator("#search-dialog")).toHaveAttribute("data-compact");
  await expectControlsInside(page, 0, 188);
  await expectScrollableResults(page);
});

test("desktop search stays anchored while results arrive", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/");
  await page.locator(SEARCH_BUTTON).click();
  const input = page.locator("#search input[type='text']");
  await expect(input).toBeFocused();
  const field = await input.boundingBox();
  await page.locator("#search-close").click();
  await openSearch(page);
  expect((await input.boundingBox())!.y).toBe(field!.y);
  const bounds = await page.locator("#search-dialog").boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.y).toBeCloseTo(108, 0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(793);
  expect(bounds!.width).toBeLessThanOrEqual(640);
});

test("the search input stays usable at 200% text size with the keyboard open", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await openWithLargeText(page, "/");
  const input = await openSearch(page);
  const clear = page.locator("#search-clear");
  const close = page.locator("#search-close");
  for (const height of [660, 220]) {
    await page.setViewportSize({ width: 320, height });
    if (height === 220) {
      await expect(page.locator("#search-dialog")).toHaveAttribute(
        "data-compact",
      );
    }
    // The clear and close controls used to shrink the field to zero.
    const bounds = (await input.boundingBox())!;
    const clearBounds = (await clear.boundingBox())!;
    const closeBounds = (await close.boundingBox())!;
    expect(bounds.width).toBeGreaterThanOrEqual(120);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(clearBounds.x);
    expect(clearBounds.width).toBeGreaterThanOrEqual(44);
    expect(closeBounds.width).toBeGreaterThanOrEqual(44);
    if (height === 220) {
      expect(clearBounds.x + clearBounds.width).toBeLessThan(closeBounds.x);
    }
    await expectControlsInside(page, 0, height);
    await expectScrollableResults(page);
  }
  await clear.click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await close.click();
  await expect(page.locator(SEARCH_BUTTON)).toBeFocused();
});

test("typing before the index is ready, keyboard traversal and pagination keep a single input", async ({
  page,
}) => {
  let release!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  let loading = false;
  await page.route("**/pagefind/pagefind.js*", async (route) => {
    loading = true;
    await wait;
    await route.continue();
  });
  await page.goto("/");
  await page.keyboard.press("Control+k");
  const field = page.getByRole("textbox", { name: "검색어" });
  await expect(field).toBeFocused();
  await field.fill("OSTEP");
  await expect.poll(() => loading).toBe(true);
  await expect(page.locator("#search-load-status")).toContainText(
    "불러오는 중",
  );
  await expect(page.locator("#search input")).toHaveCount(1);
  release();
  const results = page.locator(".search-result");
  await expect(results).toHaveCount(8);
  await expect(field).toHaveValue("OSTEP");
  await field.press("ArrowDown");
  await expect(results.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(results.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(field).toBeFocused();
  await page.locator("#search-more").click();
  await expect(results).toHaveCount(16);
  await expect(results.nth(8)).toBeFocused();
  await page.locator("#search-clear").click();
  await expect(field).toHaveValue("");
  await expect(field).toBeFocused();
  await expect(results).toHaveCount(0);
  await field.fill("회고");
  await expect(results.first()).toContainText("회고");
  const target = await results.first().getAttribute("href");
  await field.press("Enter");
  await expect(page).toHaveURL(target!);
  await expect(page.locator("#search-dialog")).not.toBeVisible();
});

test("a short landscape keyboard leaves the search field, close control and results accessible", async ({
  page,
}) => {
  await page.setViewportSize({ width: 780, height: 390 });
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), {
      height: 188,
      offsetTop: 40,
      width: 780,
      offsetLeft: 0,
      scale: 1,
    });
    Object.defineProperty(window, "visualViewport", { value: viewport });
  });
  await page.goto("/");
  await openSearch(page);
  await expectControlsInside(page, 40, 228);
  await expectScrollableResults(page);
  await expect(page.locator("#search-dialog")).toHaveAttribute("data-compact");
  await page.locator("#search-close").click();
  await expect(page.locator("#search-dialog")).not.toHaveAttribute(
    "data-compact",
  );
});
