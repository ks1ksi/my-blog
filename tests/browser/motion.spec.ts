import { SEARCH_BUTTON } from "./controls";
import { expect, test } from "@playwright/test";
import { openScrollableArchive } from "./archive";

const PHOTO = "/blog/2024---2025-회고/";
const ARTICLE = "/blog/ostep-33-event-based-concurrency/";

// The rest of the suite reduces motion. These check that moving interfaces
// settle in the same state and can be interrupted.
test.use({ reducedMotion: "no-preference" });
test.beforeEach(async ({ page }) => {
  await page.route("https://giscus.app/**", (route) => route.abort());
});

test("the image viewer returns to its thumbnail and can close twice in a row", async ({
  page,
}) => {
  await page.goto(PHOTO);
  const trigger = page.locator(".image-trigger").first();
  const thumbnail = trigger.locator("img");
  const dialog = page.locator("#image-viewer");
  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await expect(thumbnail).toHaveCSS("opacity", "1");

  // Interrupt both directions.
  await trigger.click();
  await dialog.locator("[data-close]").evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(dialog).not.toBeVisible();
  await expect(dialog).not.toHaveAttribute("data-closing");
  await expect(thumbnail).toHaveCSS("opacity", "1");
  await trigger.click();
  await expect(dialog.locator("img")).toBeVisible();
});

test("theme colors settle together and release the transition", async ({
  page,
}) => {
  await page.goto(ARTICLE);
  await page.locator("#theme-toggle").click();
  await page.locator('[data-theme-value="dark"]').click();
  const root = page.locator("html");
  await expect(root).not.toHaveAttribute("data-theme-changing");
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(12, 12, 14)",
  );
  await expect(page.locator(".site-header")).toHaveCSS(
    "background-color",
    "rgb(12, 12, 14)",
  );
});

test("the outline follows reading and in-page links leave history immediate", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(ARTICLE);
  const links = page.locator(".toc-rail a");
  await expect(page.locator("[data-table-of-contents]")).toBeHidden();
  await expect(links.first()).toHaveAttribute("aria-current", "location");
  const target = links.nth(3);
  await target.click();
  await expect(target).toHaveAttribute("aria-current", "location");
  await expect(page.locator(".toc-rail [aria-current]")).toHaveCount(1);
  await expect(page.locator("html")).not.toHaveAttribute("data-smooth-scroll");
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeLessThan(2);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".toc-rail")).toBeHidden();
  await expect(page.locator("[data-table-of-contents]")).toBeVisible();
});

test("closing a pinned year keeps its heading in place", async ({ page }) => {
  await openScrollableArchive(page);
  // An open year below keeps the page long enough to hold the heading. The
  // newest years can be too short to pin theirs, so take the last but one.
  const id = await page
    .locator("[data-year-details][open]")
    .nth(-2)
    .getAttribute("id");
  const year = page.locator(`#${id}`);
  const summary = year.locator("summary");
  await year.evaluate((node) =>
    window.scrollTo(0, node.getBoundingClientRect().top + scrollY + 100),
  );
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(resolve)),
  );
  const box = (await summary.boundingBox())!;
  const pinned = box.y;
  // locator.click() would first scroll to the heading's unpinned position.
  await page.mouse.click(box.x + 20, box.y + box.height / 2);
  await expect(year).toHaveJSProperty("open", false);
  expect(
    Math.abs((await summary.boundingBox())!.y - pinned),
  ).toBeLessThanOrEqual(1);
});

test("a slow page acknowledges the tapped row until it arrives", async ({
  page,
}) => {
  await page.goto("/");
  const card = page.locator(".post-card").first();
  const link = card.locator(".post-link");
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(
    await link.evaluate((node: HTMLAnchorElement) => node.href),
    async (route) => {
      await promise;
      await route.continue();
    },
  );
  await link.click();
  await expect(card).toHaveAttribute("data-pending");
  await expect(page.locator(".navigation-progress")).toBeVisible();
  resolve();
  await expect(page.locator("article[data-pagefind-body]")).toBeVisible();
  await expect(page.locator(".navigation-progress")).toHaveCount(0);
});

test("search offers shortcuts before a query and arrows reach them", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(SEARCH_BUTTON).click();
  const input = page.locator("#search input[type='text']");
  const shortcuts = page.locator(".search-shortcuts a");
  await expect(shortcuts.first()).toBeVisible();
  await expect(page.locator("#search")).toHaveAttribute("aria-busy", "false");
  await input.press("ArrowDown");
  await expect(shortcuts.first()).toBeFocused();
  await input.fill("OSTEP");
  await expect(shortcuts.first()).toBeHidden();
  await input.fill("");
  await shortcuts.first().click();
  await expect(page).toHaveURL(/\/blog\/$/);
  await expect(page.locator("#search-dialog")).not.toBeVisible();
});
