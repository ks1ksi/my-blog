type Section = { links: HTMLAnchorElement[]; heading: HTMLElement };

let rail: HTMLElement | null = null;
let label: HTMLElement | null = null;
let article: HTMLElement | null = null;
let title: HTMLElement | null = null;
let header: HTMLElement | null = null;
let sections: Section[] = [];
let active: Section | undefined;
let frame = 0;

/** The last heading at or above the reading line, or the first one before it. */
export function activeIndex(tops: readonly number[], line: number) {
  let index = 0;
  for (const [i, top] of tops.entries()) if (top <= line) index = i;
  return index;
}

/** How much of the article has passed the bottom of the screen, from 0 to 1. */
export function readShare(top: number, height: number, viewport: number) {
  const distance = height - viewport;
  if (distance <= 0) return top + height <= viewport ? 1 : 0;
  return Math.min(1, Math.max(0, -top / distance));
}

function markActive(next: Section) {
  if (next === active) return;
  for (const link of active?.links ?? []) link.removeAttribute("aria-current");
  for (const link of next.links) link.setAttribute("aria-current", "location");
  active = next;
}

function moveRail(link: HTMLAnchorElement) {
  if (!rail?.getClientRects().length) return;
  rail.style.setProperty("--toc-top", `${link.offsetTop}px`);
  rail.style.setProperty("--toc-height", `${link.offsetHeight}px`);
  rail.dataset.ready = "";
  // Scroll only the outline, never the page.
  const above = link.offsetTop - rail.scrollTop;
  if (above < 0 || above + link.offsetHeight > rail.clientHeight)
    rail.scrollTop = link.offsetTop - rail.clientHeight / 2;
}

function update() {
  frame = 0;
  if (!header?.isConnected) return;
  const root = document.documentElement;
  header.toggleAttribute("data-scrolled", window.scrollY > 4);
  if (!article || !title) return;
  const line = parseFloat(getComputedStyle(root).scrollPaddingTop) + 8 || 104;
  const pastTitle = title.getBoundingClientRect().bottom < header.offsetHeight;
  header.toggleAttribute("data-past-title", pastTitle);
  const body = article.getBoundingClientRect();
  root.style.setProperty(
    "--read",
    readShare(body.top, body.height, window.innerHeight).toFixed(3),
  );
  if (!sections.length) return;
  const tops = sections.map(
    ({ heading }) => heading.getBoundingClientRect().top,
  );
  const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
  const next = sections[atEnd ? sections.length - 1 : activeIndex(tops, line)];
  markActive(next);
  moveRail(next.links[0]);
  // The introduction has no heading of its own.
  if (label)
    label.textContent =
      tops[0] > line && !atEnd ? "목차" : next.heading.textContent;
}

function schedule() {
  if (!frame) frame = window.requestAnimationFrame(update);
}

export function initReading() {
  header = document.querySelector(".site-header");
  article = document.querySelector("article[data-pagefind-body]");
  title = document.querySelector(".article-title");
  rail = document.querySelector(".toc-rail nav");
  label = document.querySelector("button.dock-section .dock-label");
  active = undefined;
  sections = [];
  const inner = header?.querySelector<HTMLElement>(".header-inner");
  if (inner && title) inner.dataset.title = title.textContent.trim();
  const other = [
    ...document.querySelectorAll<HTMLAnchorElement>(".sheet-list a"),
  ];
  for (const [i, link] of [...(rail?.querySelectorAll("a") ?? [])].entries()) {
    const heading = document.getElementById(
      decodeURIComponent(link.hash.slice(1)),
    );
    if (heading)
      sections.push({ links: other[i] ? [link, other[i]] : [link], heading });
  }
  update();
  const current = header;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => current?.setAttribute("data-live", "")),
  );
}

export function registerReading() {
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
}
