import { expect, test } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import sharp from "sharp";

test("one tag activation requests its archive only once on a slow network", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/tags/");
  const link = page.locator(".tag-index a").first();
  const target = await link.evaluate((el: HTMLAnchorElement) => el.href);
  const title = await link.locator(".tag-name").innerText();
  const origin = await page.evaluate(() => performance.timeOrigin);
  const requests: string[] = [];
  await page.route(target, async (route) => {
    requests.push(route.request().resourceType());
    // Keep the navigation pending past the router's hover debounce. Some
    // touch browsers synthesize mouseenter as part of the same tap.
    await delay(300);
    await route.continue();
  });
  if (hasTouch) await link.tap();
  else {
    await link.hover();
    await link.click();
  }
  await expect(page.locator(".tag-heading h1")).toHaveText(title);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(origin);
  expect(requests).toEqual(["fetch"]);
});

test("tag emphasis follows mouse and keyboard input without sticking after a tap", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/tags/");
  const link = page.locator(".tag-index a").first();
  const name = link.locator(".tag-name");
  const normal = await name.evaluate((el) => getComputedStyle(el).color);
  const accent = await link
    .locator(".tag-prefix")
    .evaluate((el) => getComputedStyle(el).color);
  if (hasTouch) {
    const title = await name.innerText();
    await link.tap();
    await expect(page.locator(".tag-heading h1")).toHaveText(title);
    await page.goBack();
  } else {
    await link.hover();
    await expect(name).toHaveCSS("color", accent);
    await page.mouse.move(0, 0);
  }
  await expect(name).toHaveCSS("color", normal);
  await expect(name).toHaveCSS("text-decoration-line", "none");

  // An external keyboard may be used even on touch-only screens.
  await page.keyboard.press("Tab");
  await link.focus();
  await expect(link).toBeFocused();
  await expect(name).toHaveCSS("color", accent);
  await expect(name).toHaveCSS("text-decoration-line", "underline");
});

test("archive year headings respond to mouse and keyboard without sticking on touch", async ({
  page,
  hasTouch,
}) => {
  await page.goto("/blog/");
  const details = page.locator("[data-year-details]").first();
  const summary = details.locator("summary");
  const year = summary.getByRole("heading");
  const count = summary.locator(".year-count");
  const normal = await year.evaluate((el) => getComputedStyle(el).color);
  const muted = await count.evaluate((el) => getComputedStyle(el).color);
  const mark = summary.locator(".year-mark");
  const accent = await mark.evaluate((el) => getComputedStyle(el).color);
  const verticalStroke = () =>
    mark.evaluate((el) => getComputedStyle(el, "::after").transform);
  expect(accent).not.toBe(normal);
  await expect(details).toHaveJSProperty("open", true);
  expect(await verticalStroke()).toBe("matrix(1, 0, 0, 0, 0, 0)");
  if (hasTouch) {
    await summary.tap();
    await expect(details).toHaveJSProperty("open", false);
    await expect.poll(verticalStroke).toBe("none");
  } else {
    await summary.hover();
    await expect(year).toHaveCSS("color", accent);
    await expect(count).toHaveCSS("color", muted);
    await page.mouse.move(0, 0);
  }
  await expect(year).toHaveCSS("color", normal);

  await page.keyboard.press("Tab");
  await summary.focus();
  await expect(summary).toBeFocused();
  await expect(year).toHaveCSS("color", accent);
  await expect(count).toHaveCSS("color", muted);
  await page.keyboard.press("Tab");
  await expect(year).toHaveCSS("color", normal);
});

test("changing the accent repaints the hash without tinting the tag text", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 844 });
  await page.goto("/tags/");
  const tag = page.locator(".tag-index a > span:first-child").first();
  await tag.waitFor();
  await page.evaluate(() => document.fonts.ready);

  // Measure the first character independently of the markup used to style it.
  const start = await tag.evaluate((el) => {
    const text = document
      .createTreeWalker(el, NodeFilter.SHOW_TEXT)
      .nextNode()!;
    const hash = document.createRange();
    hash.setStart(text, 0);
    hash.setEnd(text, 1);
    // Exclude the fractional pixel at the glyph boundary.
    return (
      Math.ceil(hash.getBoundingClientRect().right) -
      Math.floor(el.getBoundingClientRect().left) +
      1
    );
  });

  // Compare paints of the same glyphs. LCD antialiasing can produce blue
  // pixels along black letters even when the CSS color is correct.
  const sample = async () => {
    const pixels = sharp(
      await tag.screenshot({ scale: "css", animations: "disabled" }),
    ).removeAlpha();
    const { width, height } = await pixels.metadata();
    const read = (left: number, size: number) =>
      pixels
        .clone()
        .extract({ left, top: 0, width: size, height })
        .raw()
        .toBuffer();
    return {
      hash: await read(0, start),
      letters: await read(start, width - start),
    };
  };

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html.dark")).toHaveCount(
      colorScheme === "dark" ? 1 : 0,
    );
    const original = await sample();
    await tag.evaluate((el) =>
      el.style.setProperty("--color-accent", "var(--color-text-strong)"),
    );
    const plain = await sample();
    await tag.evaluate((el) => el.style.removeProperty("--color-accent"));
    expect(original.hash.equals(plain.hash), "hash should change").toBe(false);
    expect(
      original.letters.equals(plain.letters),
      "tag letters must keep their color",
    ).toBe(true);
  }
});

test("only the literal hash is accented and the tag count matches its results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 844 });
  await page.goto("/tags/");
  const links = page.locator(".tag-index a");
  const total = await links.count();
  expect(total).toBeGreaterThan(0);
  await expect(page.locator(".page-heading p")).toHaveText(`${total}개`);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator("html.dark")).toHaveCount(
      colorScheme === "dark" ? 1 : 0,
    );
    const broken = await links.evaluateAll((anchors) => {
      const title = getComputedStyle(
        document.querySelector(".page-heading h1")!,
      ).color;
      const accent = getComputedStyle(
        document.querySelector(".primary-nav [aria-current]")!,
      ).color;
      return anchors
        .filter((a) => {
          const tag = a.querySelector(".tag-name");
          const prefix = tag?.querySelector(".tag-prefix");
          if (!tag || !prefix || prefix.textContent !== "#") return true;
          return (
            tag.textContent !== "#" + a.getAttribute("href")!.split("/")[2] ||
            getComputedStyle(prefix).color !== accent ||
            getComputedStyle(tag).color !== title ||
            getComputedStyle(tag, "::first-letter").color !== title
          );
        })
        .map((a) => a.textContent);
    });
    expect(broken).toEqual([]);
  }

  const target = links.filter({ hasText: "#divide-and-conquer" });
  const count = Number(await target.locator(".tag-count").textContent());
  await expect(target).toHaveAccessibleName(
    `#divide-and-conquer ${count} 개의 글`,
  );
  await target.click();
  await expect(page.locator(".page-heading h1")).toHaveText(
    "#divide-and-conquer",
  );
  await expect(page.locator(".post-card")).toHaveCount(count);
  await expect(page.locator(".page-heading p")).toHaveText(`글 ${count}개`);
});

test("wrapped tag rows use their full tap area and large text keeps short menu labels together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/tags/");
  for (const size of ["100%", "150%", "200%"]) {
    const result = await page.evaluate(async (size) => {
      const root = document.documentElement;
      root.style.fontSize = size;
      await document.fonts.ready;
      await new Promise(requestAnimationFrame);
      const rows = [...document.querySelectorAll(".tag-index li")];
      const shortLinks = rows.filter((row) => {
        const box = row.querySelector("a")!.getBoundingClientRect();
        return (
          box.height < 44 || row.getBoundingClientRect().height - box.height > 1
        );
      });
      const wrapped = [...document.querySelectorAll(".primary-nav a")].filter(
        (a) => {
          const range = document.createRange();
          range.selectNodeContents(a);
          return range.getClientRects().length > 1;
        },
      );
      return {
        columns: new Set(rows.map((r) => r.getBoundingClientRect().left)).size,
        shortLinks: shortLinks.length,
        wrapped: wrapped.length,
      };
    }, size);
    expect(result).toEqual({
      columns: size === "100%" ? 2 : 1,
      shortLinks: 0,
      wrapped: 0,
    });
  }
});
