import { openScrollableArchive } from "./archive";
import { expect, test, type Page } from "@playwright/test";

const ARTICLE = "/blog/ostep-33-event-based-concurrency/";

test.use({
  viewport: { width: 412, height: 839 },
  reducedMotion: "no-preference",
});

const headerMotion = (page: Page) =>
  page.evaluate(
    () =>
      document
        .getAnimations()
        .filter((animation) =>
          (animation.effect as KeyframeEffect).target?.closest(".site-header"),
        ).length,
  );

test("the bottom bar switches tabs and shows where the reader is", async ({
  page,
}) => {
  await page.goto("/");
  const tabs = page.locator(".dock-tab");
  await expect(tabs.nth(0)).toHaveAttribute("aria-current", "page");
  await tabs.nth(1).click();
  await expect(page).toHaveURL(/\/blog\/$/);
  await expect(tabs.nth(1)).toHaveAttribute("aria-current", "page");
  await page.locator(".dock-search").click();
  await expect(page.locator("#search-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".dock-search")).toBeFocused();
});

test("only the content moves between pages, never the header", async ({
  page,
}) => {
  await openScrollableArchive(page);
  await page.evaluate(() => window.scrollTo(0, 300));
  for (const [act, direction] of [
    [() => page.locator(".post-link").nth(5).click(), "deeper"],
    [() => page.goBack(), "back"],
  ] as const) {
    const swapped = page.evaluate(
      () =>
        new Promise<string[]>((resolve) =>
          document.addEventListener(
            "astro:after-swap",
            () =>
              requestAnimationFrame(() =>
                resolve(
                  document.getAnimations().map((animation) => {
                    const { target } = animation.effect as KeyframeEffect;
                    return (
                      target?.closest("main, header, .dock")?.tagName ?? ""
                    );
                  }),
                ),
              ),
            { once: true },
          ),
        ),
    );
    await act();
    expect(await swapped).toContain("MAIN");
    expect(await headerMotion(page)).toBe(0);
    await expect(page.locator("html")).toHaveAttribute(
      "data-navigation",
      direction,
    );
  }
});

test("the outline sheet opens at the current section, drags shut and jumps", async ({
  page,
}) => {
  await page.goto(ARTICLE);
  const sheet = page.locator("#toc-sheet");
  const open = page.locator("button.dock-section");
  await open.click();
  await expect(sheet).toBeVisible();
  await page.evaluate(() =>
    Promise.allSettled(document.getAnimations().map((a) => a.finished)),
  );
  const grip = (await sheet.locator(".sheet-grip").boundingBox())!;
  const x = grip.x + 150;
  const y = grip.y + 20;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 260, { steps: 5 });
  await page.mouse.up();
  await expect(sheet).toBeHidden();
  await open.click();
  const link = sheet.locator(".sheet-list a").nth(3);
  await link.click();
  await expect(sheet).toBeHidden();
  await expect(open.locator(".dock-label")).toHaveText(
    (await link.textContent())!.trim(),
  );
  await expect(page.locator(".site-header")).toHaveAttribute("data-past-title");
});
