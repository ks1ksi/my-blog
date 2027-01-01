import { test, expect } from "@playwright/test";

test("the train starts still, shifts with the theme and respects reduced motion", async ({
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

test("bridge taps and keyboard activation speed up one lap without restarting it", async ({
  page,
  hasTouch,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  const bridge = page.getByRole("button", { name: /전철 출발/ });
  const trip = page.locator(".river-scene .trip");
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
  const bridge = page.getByRole("button", { name: /전철 출발/ });
  const trip = page.locator(".river-scene .trip");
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
    // Short names stay narrower than 44px so that tags are spaced evenly.
    expect(height).toBeGreaterThanOrEqual(44);
    expect(width).toBeGreaterThanOrEqual(36);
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

test("article tags are spaced evenly without overlapping tap areas", async ({
  page,
}) => {
  await page.goto("/blog/백준-25406번-식사-계획-세우기/");
  await page.evaluate(() => document.fonts.ready);
  const tags = await page
    .locator(".article-tags .post-tag")
    .evaluateAll((els) =>
      els.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el.querySelector(".post-tag-label")!);
        const text = range.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        return {
          top: box.top,
          left: box.left,
          right: box.right,
          textLeft: text.left,
          textRight: text.right,
        };
      }),
    );
  const pairs = tags
    .slice(1)
    .map((tag, i) => [tags[i], tag] as const)
    .filter(([a, b]) => a.top === b.top);
  expect(pairs.length).toBeGreaterThan(2);
  const gaps = pairs.map(([a, b]) => b.textLeft - a.textRight);
  expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThan(1);
  for (const [a, b] of pairs) expect(b.left - a.right).toBeGreaterThan(-0.1);
});

test("a pressed post tag is filled evenly around its text", async ({
  page,
}) => {
  await page.goto("/blog/ostep-33-event-based-concurrency/");
  const tag = page.locator(".article-tags .post-tag").first();
  const label = tag.locator(".post-tag-label");
  await tag.hover();
  await page.mouse.down();
  await expect(tag).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await expect(label).toHaveCSS("background-color", "rgb(228, 226, 248)");
  const [left, right] = await label.evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const fill = element.getBoundingClientRect();
    return [text.left - fill.left, fill.right - text.right];
  });
  expect(left).toBeGreaterThan(4);
  expect(Math.abs(left - right)).toBeLessThan(1);
});

test("panel controls show a press without relying on hover", async ({
  page,
  hasTouch,
}) => {
  const search = "[data-search-open]:visible";
  const controls = [
    [search, "#search-close"],
    [search, ".search-shortcuts a"],
    ["#theme-toggle", ".theme-picker button"],
  ];
  if (hasTouch) controls.push([".dock-section", ".sheet-list a[aria-current]"]);
  for (const [opener, selector] of controls) {
    await page.goto("/blog/ostep-33-event-based-concurrency/");
    await page.locator(opener).click();
    const control = page.locator(selector).first();
    await control.hover();
    await page.mouse.down();
    await expect(control).toHaveCSS("background-color", "rgb(228, 226, 248)");
    await page.mouse.move(1, 1);
    await page.mouse.up();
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
