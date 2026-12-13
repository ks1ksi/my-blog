import { expect, test } from "@playwright/test";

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
