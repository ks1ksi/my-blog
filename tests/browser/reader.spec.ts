import { ARCHIVE_LINK, SEARCH_BUTTON } from "./controls";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { SITE_COLORS } from "../../src/lib/brand";
import { openWithLargeText } from "./large-text";

const PHOTO = "/blog/2024---2025-회고/";
const ARTICLE = "/blog/ostep-33-event-based-concurrency/";
const LONG_LINK = "/blog/백준-11689번-gcdn-k--1/";
const INLINE_CODE = "/blog/백준-13504번-xor-합/";
const FORMULA = "/blog/백준-13489번-vještica/";
const NESTED_LIST = "/blog/2024-lg-cns-채용연계형-인턴-지원-및-합격-후기/";
const DARK_BACKGROUND = "rgb(12, 12, 14)";

test("adding copy controls keeps the original code block and reader focus", async ({
  page,
}) => {
  const scripts = Promise.withResolvers<void>();
  await page.route("**/_astro/*.js", async (route) => {
    await scripts.promise;
    await route.continue();
  });
  try {
    await page.goto("/blog/백준-9370번-미확인-도착지/", {
      waitUntil: "commit",
    });
    const frame = page.locator("article .copy-code-wrapper").first();
    const block = frame.locator("pre");
    await expect(block).toBeVisible();
    await expect(frame.locator(".copy-code")).toHaveCount(0);
    // With scripts deliberately pending, some engines wait for the load
    // event before resolving document.fonts.ready. Measure the toolbar's
    // own space independently of font swaps in the preceding text.
    const before = await page.evaluate(() => {
      const node = document.querySelector<HTMLElement>(
        "article .copy-code-wrapper pre",
      )!;
      node.focus({ preventScroll: true });
      return (
        node.getBoundingClientRect().top -
        node.parentElement!.getBoundingClientRect().top
      );
    });
    scripts.resolve();
    await expect(frame.locator(".copy-code")).toBeVisible();
    await expect(block).toBeFocused();
    const after = await block.evaluate(
      (node) =>
        node.getBoundingClientRect().top -
        node.parentElement!.getBoundingClientRect().top,
    );
    expect(before).toBeGreaterThanOrEqual(44);
    expect(Math.abs(after - before)).toBeLessThanOrEqual(1);
  } finally {
    scripts.resolve();
  }
});

test("a rounded responsive image keeps its reserved height at 200% text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 945 });
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route("**/_astro/*.webp", async (route) => {
    await promise;
    await route.continue();
  });
  try {
    await page.goto("/blog/1162번-도로포장/", {
      waitUntil: "domcontentloaded",
    });
    await page.evaluate(async () => {
      document.documentElement.style.fontSize = "200%";
      await document.fonts.ready;
    });
    const image = page.locator("article[data-pagefind-body] img").first();
    await image.scrollIntoViewIfNeeded();
    const height = () =>
      image.evaluate((img) => img.getBoundingClientRect().height);
    const before = await height();
    expect(before).toBeGreaterThan(200);
    expect(await image.evaluate((img: HTMLImageElement) => img.complete)).toBe(
      false,
    );
    resolve();
    // Scrolling can return before a lazy image has selected its srcset
    // candidate. Calling decode() during that change can reject the old request.
    await expect(image).toHaveJSProperty("complete", true);
    await image.evaluate((img: HTMLImageElement) => img.decode());
    expect(await height()).toBeCloseTo(before, 2);
  } finally {
    resolve();
  }
});

test("a full-resolution image opens by keyboard, zooms and returns focus without moving the page", async ({
  page,
}) => {
  await page.goto(PHOTO);
  const trigger = page.locator(".image-trigger").first();
  await trigger.scrollIntoViewIfNeeded();
  await trigger.focus();
  const pos = await page.evaluate(() => scrollY);
  const original = await trigger
    .locator("img")
    .evaluate((node) => (node as HTMLImageElement).src);
  await page.keyboard.press("Enter");
  const dialog = page.locator("#image-viewer");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS("background-color", DARK_BACKGROUND);
  await expect(dialog.locator("[data-close]")).toHaveCSS(
    "color",
    "rgb(247, 247, 249)",
  );
  await expect(dialog.locator("[data-close]")).toBeFocused();
  await expect(dialog.locator("a")).toHaveAttribute("href", original);
  await expect(dialog.locator("img")).toHaveAttribute("src", original);
  await expect(dialog.locator("img")).toHaveAttribute(
    "alt",
    (await trigger.locator("img").getAttribute("alt")) ?? "",
  );
  const frame = dialog.locator(".viewer-frame");
  const zoom = dialog.locator("[data-zoom]");
  await expect(zoom).toBeVisible();
  expect(await frame.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await zoom.click();
  await expect(zoom).toHaveText("화면 맞춤");
  expect(
    await frame.evaluate(
      (el) => el.scrollWidth > el.clientWidth && el.scrollLeft > 0,
    ),
  ).toBe(true);
  await page.keyboard.press("/");
  await expect(page.locator("#search-dialog")).not.toBeVisible();
  await zoom.click();
  await expect(frame).not.toHaveAttribute("data-zoomed");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(dialog.locator("img")).toHaveCount(0);
  expect(
    Math.abs((await page.evaluate(() => scrollY)) - pos),
  ).toBeLessThanOrEqual(2);
});

test("a failed full-size download keeps a usable preview and close control", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 675 });
  await page.goto(PHOTO);
  const trigger = page.locator(".image-trigger").first();
  await trigger.scrollIntoViewIfNeeded();
  const urls = await trigger.locator("img").evaluate(async (node) => {
    const photo = node as HTMLImageElement;
    await photo.decode();
    return { src: photo.src, preview: photo.currentSrc };
  });
  expect(urls.preview).not.toBe(urls.src);
  await page.route(urls.src, (route) => route.abort("failed"));
  await trigger.click();
  const dialog = page.locator("#image-viewer");
  await expect(dialog.locator('[role="status"]')).toContainText(
    "불러오지 못했습니다",
  );
  await expect(dialog.locator("img")).toHaveAttribute("src", urls.preview);
  await dialog.locator("[data-close]").click();
  await expect(trigger).toBeFocused();
});

test("enlarged text leaves space to see and pan the photo on short screens", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 660 });
  await openWithLargeText(page, PHOTO);
  await page.locator(".image-trigger").first().click();
  const viewer = page.locator("#image-viewer");
  const frame = viewer.locator(".viewer-frame");
  const close = viewer.getByRole("button", { name: "이미지 닫기" });
  const zoom = viewer.locator("[data-zoom]");
  await expect(zoom).toBeVisible();
  await page.setViewportSize({ width: 320, height: 220 });
  const original = viewer.getByRole("link", { name: "새 탭에서 열기" });
  for (const control of [original, zoom, close]) {
    const box = (await control.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y + box.height).toBeLessThanOrEqual(70);
  }
  expect((await frame.locator("img").boundingBox())!.height).toBeGreaterThan(
    90,
  );
  await zoom.click();
  await close.focus();
  await page.keyboard.press("Tab");
  await expect(frame).toBeFocused();
  const start = await frame.evaluate((node) => node.scrollLeft);
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() => frame.evaluate((node) => node.scrollLeft))
    .toBeGreaterThan(start);
  await page.keyboard.press("Tab");
  await expect(viewer.locator(".viewer-caption")).toBeFocused();
  await close.click();
  await expect(viewer).not.toBeVisible();
});

test("image controls and full-size dialog pass WCAG checks", async ({
  page,
}) => {
  await page.goto(PHOTO);
  const check = async () => {
    const audit = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
  };
  await check();
  await page.locator(".image-trigger").first().click();
  await expect(page.locator("#image-viewer [data-zoom]")).toBeVisible();
  await check();
});

test("the home illustration and footer links stay intact with large text", async ({
  page,
}) => {
  await openWithLargeText(page, "/");
  for (const width of [375, 768, 1024]) {
    await page.setViewportSize({ width, height: 1024 });
    const scene = (await page.locator(".river-scene").boundingBox())!;
    expect(scene.width).toBeGreaterThanOrEqual(280);
    expect(scene.x + scene.width).toBeLessThanOrEqual(width);
    const wrapped = await page.locator(".footer-links a").evaluateAll((links) =>
      links.some((link) => {
        const range = new Range();
        range.selectNodeContents(link);
        return (
          range.getBoundingClientRect().height >
          parseFloat(getComputedStyle(link).lineHeight) * 1.5
        );
      }),
    );
    expect(wrapped).toBe(false);
  }
});

test("deep lists remain readable and long formulas scroll within the reading column", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openWithLargeText(page, NESTED_LIST);
  const item = page.locator("article ul ul ul ul li").first();
  await expect(item).toBeVisible();
  expect((await item.boundingBox())!.width).toBeGreaterThan(128);
  expect(
    await item.evaluate((li) => li.scrollWidth - li.clientWidth),
  ).toBeLessThanOrEqual(1);

  await page.goto(FORMULA);
  await expect(page.locator("html")).toHaveCSS("font-size", "32px");
  const formula = page.locator("article [data-math-line]");
  await expect(formula).toHaveCSS("overflow-x", "auto");
  await expect(formula).toHaveAttribute("tabindex", "0");
  await formula.focus();
  const metrics = await formula.evaluate((line) => {
    line.scrollLeft = line.scrollWidth;
    return {
      scrolled: line.scrollLeft,
      pageOverflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  expect(metrics.scrolled).toBeGreaterThan(0);
  expect(metrics.pageOverflow).toBeLessThanOrEqual(1);
});

test("narrow screens reflow long URLs, inline code, menus and articles with larger text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const route of [
    "/",
    "/tags/",
    LONG_LINK,
    INLINE_CODE,
    "/blog/ostep-27-thread-api/",
    ARTICLE,
  ]) {
    await page.goto(route);
    for (const size of ["100%", "150%", "200%", "100%"]) {
      const overflow = await page.evaluate(async (size) => {
        document.documentElement.style.fontSize = size;
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        const nodes = document.querySelectorAll(
          "html, .header-inner, main, article, article p:not(.post-card-description), main h1, .hero-bio, .post-card",
        );
        return [...nodes]
          .filter((node) => node.scrollWidth > node.clientWidth + 2)
          .map((node) => [
            node.tagName,
            node.className,
            node.clientWidth,
            node.scrollWidth,
          ]);
      }, size);
      expect(overflow, `${route} at ${size}`).toEqual([]);
    }
  }
});

test("reduced motion applies text resizing in one frame without pushing controls off screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const frames = await page.evaluate(async () => {
    await document.fonts.ready;
    const root = document.documentElement;
    const toggle = document.querySelector("#theme-toggle")!;
    const initial = parseFloat(getComputedStyle(root).fontSize);
    const samples = [];
    for (const scale of [2, 1]) {
      root.style.fontSize = `${scale * 100}%`;
      for (let frame = 0; frame < 4; frame++) {
        await new Promise(requestAnimationFrame);
        samples.push({
          scale,
          frame,
          actual: parseFloat(getComputedStyle(root).fontSize) / initial,
          overflow:
            Math.max(root.scrollWidth, toggle.getBoundingClientRect().right) -
            root.clientWidth,
        });
      }
    }
    return samples;
  });
  expect(frames.filter((f) => f.actual !== f.scale || f.overflow > 1)).toEqual(
    [],
  );
});

test("theme selection works in WebViews without popover support", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLElement.prototype, "showPopover", {
      value: undefined,
    });
    Object.defineProperty(HTMLElement.prototype, "hidePopover", {
      value: undefined,
    });
  });
  await page.goto("/");
  const toggle = page.locator("#theme-toggle");
  const picker = page.locator("#theme-picker");
  await expect(picker).toBeHidden();
  await toggle.click();
  await expect(picker).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(picker).toBeHidden();
  await toggle.click();
  await page.locator('[data-theme-value="dark"]').click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await expect(picker).toBeHidden();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    SITE_COLORS.dark.bg,
  );
  await toggle.click();
  await page.locator("h1").click();
  await expect(picker).toBeHidden();
});

test("theme and browser tint stay in sync across tabs, navigation and system changes", async ({
  page,
  context,
}) => {
  const peer = await context.newPage();
  await Promise.all([peer.goto("/blog/"), page.goto("/")]);
  for (const [from, to, mode, background] of [
    [peer, page, "dark", DARK_BACKGROUND],
    [page, peer, "light", "rgb(252, 252, 253)"],
  ] as const) {
    await from.locator("#theme-toggle").click();
    await from.locator(`[data-theme-value="${mode}"]`).click();
    for (const tab of [from, to]) {
      await expect(tab.locator('meta[name="theme-color"]')).toHaveAttribute(
        "content",
        SITE_COLORS[mode].bg,
      );
      await expect(tab.locator(".site-header")).toHaveCSS(
        "background-color",
        background,
      );
      await expect(tab.locator(`[data-theme-value="${mode}"]`)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
    }
  }
  await peer.close();
  await page.locator("#theme-toggle").click();
  await page.locator('[data-theme-value="system"]').click();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    SITE_COLORS.dark.bg,
  );
  await page.locator(ARCHIVE_LINK).click();
  await expect(page).toHaveURL(/\/blog\/$/);
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    SITE_COLORS.dark.bg,
  );
});

test("an embedded browser without showModal can search and enlarge images", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      value: undefined,
    });
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      value: undefined,
    });
  });
  await page.goto(PHOTO);
  const button = page.locator(SEARCH_BUTTON);
  const search = page.locator("#search-dialog");
  await button.click();
  await expect(search).toHaveAttribute("aria-modal", "true");
  const input = search.locator("input");
  await expect(input).toBeFocused();
  await input.fill("운영체제");
  await expect(search.locator(".search-result").first()).toBeVisible();
  await page.locator(".site-brand").focus();
  expect(
    await search.evaluate((node) => node.contains(document.activeElement)),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await button.click();
  await page.mouse.click(3, 3);
  await expect(search).not.toBeVisible();
  const photo = page.locator(".image-trigger").first();
  await photo.click();
  await expect(page.locator("#image-viewer [data-close]")).toBeFocused();
  await expect(page.locator("#image-viewer img")).toBeVisible();
  await page.locator(".site-brand").focus();
  await expect(page.locator("#image-viewer [data-close]")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(photo).toBeFocused();
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-dialog-fallback",
  );
  await button.click();
  await input.fill("OSTEP");
  await search.locator(".search-result").first().click();
  await expect(page).toHaveURL(/\/blog\/ostep-/);
  await expect(page.locator("body")).not.toHaveAttribute(
    "data-dialog-fallback",
  );
});

test("reading links, images and native disclosures work with JavaScript disabled", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 320, height: 640 },
  });
  try {
    const page = await context.newPage();
    await page.goto("/");
    await expect(
      page.locator("#magnifying-glass, .dock-search").first(),
    ).toBeHidden();
    await expect(page.locator("#theme-toggle")).toBeHidden();
    await page.locator(".post-link").first().click();
    await expect(page.locator("article[data-pagefind-body]")).toBeVisible();
    // The newest post may have neither images nor an outline.
    await page.goto("/blog/2026-회고/");
    await expect(page.locator("article img").first()).toBeVisible();
    await page.locator(".table-of-contents summary").click();
    await expect(page.locator(".table-of-contents nav")).toBeVisible();
    await page.locator(ARCHIVE_LINK).click();
    await expect(page.locator("h1")).toHaveText("모든 글");
    await page.waitForLoadState("load");
    const last = page.locator(".year-section").last();
    await expect(last).not.toHaveAttribute("open");
    await last.locator("summary").click();
    await expect(last).toHaveAttribute("open");
    await expect(
      page.locator(".year-section").last().locator(".post-link").first(),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
