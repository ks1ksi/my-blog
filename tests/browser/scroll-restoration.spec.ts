import { openScrollableArchive } from "./archive";
import { expect, test, type Page } from "@playwright/test";

async function waitForArchive(page: Page) {
  await page.locator('[data-year-state-bound="true"]').first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    );
  });
}

for (const { reloadY, blocked } of [
  { reloadY: 0, blocked: false },
  { reloadY: 480, blocked: false },
  { reloadY: 480, blocked: true },
]) {
  test(`reload preserves current scroll ${reloadY} instead of the last Back position (storage ${blocked ? "blocked" : "available"})`, async ({
    page,
  }) => {
    if (blocked) {
      await page.addInitScript(() => {
        Object.defineProperty(window, "sessionStorage", {
          configurable: true,
          get() {
            throw new DOMException("Blocked", "SecurityError");
          },
        });
      });
    }
    // Use the archive, waiting for its fonts and disclosure layout.
    await openScrollableArchive(page);
    await page.evaluate(() => window.scrollTo(0, 1200));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(1200);

    // DOM click avoids scrolling the header into view before navigation.
    await page
      .locator(".site-brand")
      .evaluate((link) => (link as HTMLAnchorElement).click());
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await page.goBack();
    await expect(page).toHaveURL(/\/blog\/$/);
    await waitForArchive(page);
    // A DOM swap can adjust the viewport through scroll anchoring. Capture
    // the actual Back position instead of assuming it remains exactly 1200.
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeGreaterThan(800);
    const backY = await page.evaluate(() => history.state.scrollY as number);
    // Layout anchoring need not trigger Astro's scroll save. The stored Back
    // position only needs to be far from the upcoming reload position.
    expect(backY).toBeGreaterThan(800);

    await page.evaluate((y) => {
      // Model a pull-to-refresh before any scroll listeners run.
      const delayScrollSave = (event: Event) =>
        event.stopImmediatePropagation();
      window.addEventListener("scroll", delayScrollSave, true);
      window.addEventListener("scrollend", delayScrollSave, true);
      window.scrollTo(0, y);
    }, reloadY);
    expect(await page.evaluate(() => window.scrollY)).toBe(reloadY);
    expect(await page.evaluate(() => history.state.scrollY)).toBe(backY);
    await page.reload();
    await waitForArchive(page);
    // Top refresh must stay exactly at top. Allow the observed small layout
    // anchoring adjustment for a mid-page refresh, never the old Back position.
    // Without storage the opened year closes again and may shorten the page.
    await expect
      .poll(() =>
        page.evaluate(
          (y) =>
            Math.abs(
              window.scrollY -
                Math.min(
                  y,
                  document.documentElement.scrollHeight - innerHeight,
                ),
            ),
          reloadY,
        ),
      )
      .toBeLessThan(reloadY === 0 ? 1 : 64);
    const reloadedY = await page.evaluate(() => window.scrollY);

    // Check the entry passed to subsequent Back navigation before layout
    // anchoring can adjust the viewport again during the DOM swap.
    await page.evaluate(() => {
      window.addEventListener("popstate", (event) => {
        (window as Window & { traversalY?: number }).traversalY =
          event.state.scrollY;
      });
    });
    await page.goForward();
    await expect(page).toHaveURL((url) => url.pathname === "/");
    await page.goBack();
    await expect(page).toHaveURL(/\/blog\/$/);
    await waitForArchive(page);
    // The entry keeps the requested position even where the page was too short.
    expect([reloadY, reloadedY]).toContain(
      await page.evaluate(
        () => (window as Window & { traversalY?: number }).traversalY,
      ),
    );
    await expect
      .poll(() => page.evaluate((y) => Math.abs(window.scrollY - y), reloadedY))
      .toBeLessThan(reloadedY === 0 ? 1 : 64);
  });
}
