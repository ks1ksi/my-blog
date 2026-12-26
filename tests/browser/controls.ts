import type { Page } from "@playwright/test";

// The header opens search on wide screens, the bottom bar on phones.
export const SEARCH_BUTTON = "[data-search-open]:visible";
// The archive link lives in the same two places, and article pages on phones
// offer it as the bottom bar's back control.
export const ARCHIVE_LINK =
  '.primary-nav a[href="/blog/"]:visible, .dock-bar a[href="/blog/"]:visible';

/** Opens the outline, which is a bottom sheet on phones. */
export async function openOutline(page: Page) {
  const sheet = page.locator("button.dock-section");
  if (await sheet.isVisible()) {
    await sheet.click();
    return page.locator("#toc-sheet");
  }
  await page.locator("[data-table-of-contents] > summary").click();
  return page.locator("[data-table-of-contents]");
}
