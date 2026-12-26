// Pages are fetched while their links are on screen and kept in memory for a
// few minutes. The router takes them from here, so a tap never downloads the
// same page twice and Back does not wait for the network.
const LIFETIME = 5 * 60 * 1000;
const STORED_PAGES = 30;
const PAGE_LIMIT = 8;
const SETTLE_TIME = 250;
const LINKS =
  ".primary-nav a, .site-brand, .dock-bar a, .post-link, .post-navigation a";
const PAGE_PATH = /^\/(?:$|blog\/|tags\/)/;

type Page = { time: number; html: Promise<string | undefined> };
const pages = new Map<string, Page>();

type Connection = { saveData?: boolean; effectiveType?: string };

function hasSpareData() {
  const connection = (navigator as Navigator & { connection?: Connection })
    .connection;
  return !connection?.saveData && !/2g/.test(connection?.effectiveType ?? "4g");
}

const pageKey = ({ origin, pathname, search }: URL | HTMLAnchorElement) =>
  origin + pathname + search;

function storedPage(key: string) {
  const page = pages.get(key);
  if (page && Date.now() - page.time < LIFETIME) return page;
  pages.delete(key);
}

async function download(key: string, priority: RequestPriority) {
  try {
    const response = await fetch(key, { priority });
    // Redirects and errors are left to the router.
    if (!response.ok || response.redirected) return;
    if (!/^text\/html/.test(response.headers.get("content-type") ?? "")) return;
    return await response.text();
  } catch {
    return;
  }
}

function getPage(key: string, priority: RequestPriority) {
  const stored = storedPage(key);
  if (stored) return stored.html;
  const html = download(key, priority);
  pages.set(key, { time: Date.now(), html });
  if (pages.size > STORED_PAGES) pages.delete(pages.keys().next().value!);
  void html.then((text) => {
    if (text === undefined) pages.delete(key);
  });
  return html;
}

/** Resolves to undefined when the router should load the page itself. */
export async function loadStoredPage(to: URL) {
  if (to.origin !== location.origin || !PAGE_PATH.test(to.pathname)) return;
  const html = await getPage(pageKey(to), "high");
  if (!html) return;
  const next = new DOMParser().parseFromString(html, "text/html");
  if (!next.querySelector('[name="astro-view-transitions-enabled"]')) return;
  // DOMParser exposes noscript contents as markup, as in Astro's own loader.
  for (const node of next.querySelectorAll("noscript")) node.remove();
  return next;
}

export function pageToWarm(link: HTMLAnchorElement) {
  if (link.origin !== location.origin || !PAGE_PATH.test(link.pathname)) return;
  if (link.target || link.hasAttribute("download")) return;
  if (link.pathname === location.pathname) return;
  const key = pageKey(link);
  if (!storedPage(key)) return key;
}

async function warm(link: HTMLAnchorElement, priority: RequestPriority) {
  const key = pageToWarm(link);
  if (!key) return;
  const html = await getPage(key, priority);
  const font = html?.match(/data-page-font[^>]*>[^<]*?url\("([^"]+)"\)/)?.[1];
  // Fonts are immutable, so the HTTP cache keeps this copy.
  if (font) await fetch(font, { priority }).catch(() => {});
}

function handleIntent(event: Event) {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (link) void warm(link, "high");
}

let observer: IntersectionObserver | undefined;

/** Fetches the links that stay on screen, a few per page. */
export function warmVisibleLinks() {
  observer?.disconnect();
  if (!hasSpareData() || typeof IntersectionObserver === "undefined") return;
  let left = PAGE_LIMIT;
  const visible = new Set<Element>();
  const current = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) {
        visible.delete(target);
        continue;
      }
      visible.add(target);
      // Links flying past during a fast scroll are not worth the data.
      window.setTimeout(() => {
        if (observer !== current || left <= 0 || !visible.has(target)) return;
        current.unobserve(target);
        const link = target as HTMLAnchorElement;
        if (!pageToWarm(link)) return;
        left -= 1;
        void warm(link, "low");
      }, SETTLE_TIME);
    }
  });
  observer = current;
  for (const link of document.querySelectorAll(LINKS)) current.observe(link);
}

export function registerPrefetch() {
  const options = { capture: true, passive: true };
  // Touch: about 100ms before the click. Mouse: while aiming at the link.
  document.addEventListener("pointerdown", handleIntent, options);
  document.addEventListener("pointerover", handleIntent, options);
  document.addEventListener("focusin", handleIntent, options);
}
