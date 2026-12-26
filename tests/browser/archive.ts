import { expect, type Page } from "@playwright/test";

// The first two years currently hold only eight entries. On wide screens
// the collapsed list can end before the navigation regression's 1200px mark.
export async function openScrollableArchive(page: Page) {
  await page.goto("/blog/");
  await page.locator('[data-year-state-bound="true"]').first().waitFor();
  const firstClosed = page.locator("[data-year-details]:not([open])").first();
  if (await firstClosed.count()) {
    const year = await firstClosed.getAttribute("data-year");
    await firstClosed.locator("summary").click();
    await expect(page.locator(`[data-year="${year}"]`)).toHaveAttribute("open");
  }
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
  expect(
    await page.evaluate(
      () => document.documentElement.scrollHeight - innerHeight,
    ),
  ).toBeGreaterThanOrEqual(1200);
}
