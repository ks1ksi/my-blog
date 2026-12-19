import { test, expect } from "@playwright/test";

test("the train moves only on a theme change and respects reduced motion", async ({
  page,
}) => {
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const scene = page.locator(".river-scene");
  const train = scene.locator(".train");
  const bounds = await scene.boundingBox();
  const initial = await train.boundingBox();
  const started = await train.evaluate((node) => {
    node.addEventListener(
      "transitionrun",
      () => node.setAttribute("data-moved", ""),
      { once: true },
    );
    return node.getAnimations().length;
  });
  expect(started).toBe(0);

  await page.locator("#theme-toggle").click();
  await page.locator('[data-theme-value="dark"]').click();
  await expect(train).toHaveAttribute("data-moved", "");
  await expect
    .poll(() => train.evaluate((node) => node.getAnimations().length))
    .toBe(0);
  expect((await train.boundingBox())!.x).toBeGreaterThan(initial!.x);
  expect(await scene.boundingBox()).toEqual(bounds);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(train).toHaveCSS("transform", "none");
  await page.locator("#theme-toggle").click();
  await page.locator('[data-theme-value="light"]').click();
  await expect(train).toHaveCSS("transform", "none");
  await expect(train).toHaveCSS("transition-duration", "0s");
});

test("navigation moves only the arrow, and post tags have independent touch targets", async ({
  page,
  hasTouch,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const link = page.locator(".section-heading a");
  const arrow = link.locator(".nav-arrow");
  const before = await link.boundingBox();
  if (hasTouch) {
    const tag = page.locator(".post-tag").first();
    const { width, height } = (await tag.boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    const target = await tag.getAttribute("href");
    await tag.tap();
    await expect(page).toHaveURL((url) => url.pathname === target);
    await page.goBack();
    await expect(arrow).toHaveCSS("transition-duration", "0s");
    await expect(arrow).toHaveCSS("transform", "none");
  } else {
    await link.hover();
    await expect(arrow).toHaveCSS("transform", "matrix(1, 0, 0, 1, 3, 0)");
    expect(await link.boundingBox()).toEqual(before);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(arrow).toHaveCSS("transform", "none");
  }
});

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
