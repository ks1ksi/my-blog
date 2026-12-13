import { test, expect } from "@playwright/test";

test("both k stems align without fonts and the compact header keeps its home link", async ({
  page,
}) => {
  await page.route("**/*.woff2*", (route) => route.abort());
  await page.goto("/tags/");
  const home = page.getByRole("link", { name: /^ks1ksi, .* 홈$/ });
  const mark = home.locator(".brand-mark");
  const letters = home.locator(".brand-letters");
  await expect(mark).toBeVisible();
  await expect(letters).toBeVisible();
  const first = (await mark.boundingBox())!;
  const second = (await letters.locator("path").nth(2).boundingBox())!;
  expect(first.y).toBeCloseTo(second.y, 1);
  expect(first.height).toBeCloseTo(second.height, 1);

  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  await expect(letters).toBeHidden();
  await expect(mark).toBeVisible();
  const icon = (await mark.boundingBox())!;
  const nav = (await page.locator(".primary-nav").boundingBox())!;
  expect(icon.width).toBeGreaterThan(20);
  expect(icon.x + icon.width).toBeLessThan(nav.x);
  await home.click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
});
