import { expect, type Page } from "@playwright/test";

// Only the newest two years start open, and they can hold very few entries
// early in a year. Open further years until the list passes the navigation
// regression's 1200px mark, instead of assuming how many posts each year has.
const MIN_SCROLL = 1200;

const scrollRange = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight - innerHeight);

export async function openScrollableArchive(page: Page) {
  await page.goto("/blog/");
  await page.locator('[data-year-state-bound="true"]').first().waitFor();
  const closed = page.locator("[data-year-details]:not([open])");
  do {
    const firstClosed = closed.first();
    if (!(await firstClosed.count())) break;
    const year = await firstClosed.getAttribute("data-year");
    await firstClosed.locator("summary").click();
    await expect(page.locator(`[data-year="${year}"]`)).toHaveAttribute("open");
  } while ((await scrollRange(page)) < MIN_SCROLL);
  await page.evaluate(async () => {
    await document.fonts.ready;
    // Playwright retries a click on moving content by scrolling the page.
    await Promise.allSettled(
      document.getAnimations().map((animation) => animation.finished),
    );
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
  expect(await scrollRange(page)).toBeGreaterThanOrEqual(MIN_SCROLL);
}
