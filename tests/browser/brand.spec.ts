import { test, expect, type Page } from "@playwright/test";

/** The first visit sends one train through. Skip to its end. */
async function arrive(page: Page) {
  const scene = page.locator(".city-scene");
  await expect(scene).toHaveClass(/moving/);
  await scene
    .locator(".trip")
    .evaluate((node) => node.getAnimations().forEach((lap) => lap.finish()));
  await expect(scene).not.toHaveClass(/moving/);
}

test("one train passes on the first visit without moving the page", async ({
  page,
}) => {
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const scene = page.locator(".city-scene");
  const trip = scene.locator(".trip");
  const bounds = await scene.boundingBox();
  await arrive(page);
  await expect(trip).toHaveCSS("transform", "none");
  expect(await scene.boundingBox()).toEqual(bounds);

  // Coming back to the home page does not replay it.
  await page.locator(".section-heading a").click();
  await expect(page).toHaveURL(/\/blog\/$/);
  await page.goBack();
  await expect(scene).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(scene).not.toHaveClass(/moving/);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await page.waitForTimeout(1000);
  await expect(scene).not.toHaveClass(/moving/);
});

test("tunnel taps and keyboard activation speed up one lap without restarting it", async ({
  page,
  hasTouch,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const bridge = page.getByRole("button", { name: /2호선 출발/ });
  const trip = page.locator(".city-scene .trip");
  await arrive(page);
  const bounds = await bridge.boundingBox();
  expect(bounds!.height).toBeGreaterThanOrEqual(44);
  await expect(trip).toHaveCSS("transform", "none");
  const activate = () => (hasTouch ? bridge.tap() : bridge.click());
  await activate();
  const lap = await trip.evaluateHandle((node) => node.getAnimations()[0]);
  const rate = () => lap.evaluate((animation) => animation.playbackRate);
  expect(await rate()).toBe(1);
  await activate();
  await expect.poll(rate).toBeCloseTo(1.6);
  await bridge.press("Space");
  await expect.poll(rate).toBeCloseTo(2.2);
  expect(await bridge.boundingBox()).toEqual(bounds);
  await lap.evaluate(async (animation) => {
    await animation.finished;
  });
  await expect(trip).toHaveCSS("transform", "none");
  expect(await trip.evaluate((node) => node.getAnimations().length)).toBe(0);
});

test("rapid clicks are capped and turning on reduced motion cancels the ride", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const bridge = page.getByRole("button", { name: /2호선 출발/ });
  const trip = page.locator(".city-scene .trip");
  await arrive(page);
  // Dispatch all activations before the animation can advance a frame.
  await bridge.evaluate((button: HTMLButtonElement) => {
    for (let tap = 0; tap < 5; tap++) button.click();
  });
  await expect
    .poll(() =>
      trip.evaluate((node) => node.getAnimations().map((a) => a.playbackRate)),
    )
    .toEqual([2.2]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(bridge).toBeHidden();
  await expect(trip).toHaveCSS("transform", "none");
  await expect
    .poll(() => trip.evaluate((node) => node.getAnimations().length))
    .toBe(0);

  // An immediate keyboard start must survive a queued motion preference change.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await bridge.press("Enter");
  const restarted = await trip.evaluate(async (node) => {
    const [animation] = node.getAnimations();
    await animation.ready;
    return animation.playbackRate;
  });
  expect(restarted).toBe(1);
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
    // Rows leave tags out on phones. Articles keep them.
    await page.goto("/blog/ostep-33-event-based-concurrency/");
    const tag = page.locator(".post-tag:visible").first();
    const { width, height } = (await tag.boundingBox())!;
    expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
    const target = await tag.getAttribute("href");
    await tag.tap();
    await expect(page).toHaveURL((url) => url.pathname === target);
    await page.goto("/");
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
  const nav = (await page.locator(".theme-control").boundingBox())!;
  expect(icon.width).toBeGreaterThan(20);
  expect(icon.x + icon.width).toBeLessThan(nav.x);
  await home.click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
});
