// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
  document.body.replaceChildren();
});

const link = (href: string) => {
  document.body.innerHTML = `<a href="${href}">글</a>`;
  return document.querySelector("a")!;
};

it("warms only other pages of this site", async () => {
  const { pageToWarm } = await import("./prefetch");
  expect(pageToWarm(link("/blog/a/#part"))).toBe(`${location.origin}/blog/a/`);
  expect(pageToWarm(link("https://example.com/blog/a/"))).toBeUndefined();
  expect(pageToWarm(link("/rss.xml"))).toBeUndefined();
  expect(pageToWarm(link(location.pathname + "#top"))).toBeUndefined();
});

it("fetches a touched page and its font once", async () => {
  const fetch = vi.fn(async (url: string) => ({
    ok: true,
    headers: new Headers({ "content-type": "text/html" }),
    text: async () =>
      url.endsWith("/blog/b/")
        ? '<meta name="astro-view-transitions-enabled"><style data-page-font="P">@font-face{src:url("/_astro/p.woff2")}</style>'
        : "",
  }));
  vi.stubGlobal("fetch", fetch);
  const { loadStoredPage, registerPrefetch } = await import("./prefetch");
  registerPrefetch();
  const target = link("/blog/b/");
  target.dispatchEvent(new Event("pointerdown", { bubbles: true }));
  target.dispatchEvent(new Event("pointerover", { bubbles: true }));
  await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  expect(fetch.mock.calls.map(([url]) => url)).toEqual([
    `${location.origin}/blog/b/`,
    "/_astro/p.woff2",
  ]);
  // The navigation reuses the page instead of requesting it again.
  const next = await loadStoredPage(new URL("/blog/b/", location.href));
  expect(next?.querySelector("[data-page-font]")).not.toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("leaves redirects and failures to the router", async () => {
  const fetch = vi.fn(async () => ({ ok: true, redirected: true }));
  vi.stubGlobal("fetch", fetch);
  const { loadStoredPage } = await import("./prefetch");
  const url = new URL("/blog/moved/", location.href);
  expect(await loadStoredPage(url)).toBeUndefined();
  await loadStoredPage(url);
  expect(fetch).toHaveBeenCalledTimes(2);
});
