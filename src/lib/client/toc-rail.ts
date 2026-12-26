type Section = { link: HTMLAnchorElement; heading: HTMLElement };

let rail: HTMLElement | null = null;
let sections: Section[] = [];
let active: Section | undefined;
let frame = 0;

/** The last heading at or above the reading line, or the first one before it. */
export function activeIndex(tops: readonly number[], line: number) {
  let index = 0;
  for (const [i, top] of tops.entries()) if (top <= line) index = i;
  return index;
}

function update() {
  frame = 0;
  if (!rail?.isConnected || !rail.getClientRects().length) return;
  const root = document.documentElement;
  const atEnd = window.scrollY + window.innerHeight >= root.scrollHeight - 2;
  // Fragment links stop at scroll-padding-top. Allow for sub-pixel rounding.
  const line = parseFloat(getComputedStyle(root).scrollPaddingTop) + 8 || 104;
  const next = atEnd
    ? sections.at(-1)
    : sections[
        activeIndex(
          sections.map(({ heading }) => heading.getBoundingClientRect().top),
          line,
        )
      ];
  if (!next) return;
  if (next !== active) {
    active?.link.removeAttribute("aria-current");
    next.link.setAttribute("aria-current", "location");
    active = next;
  }
  const { link } = next;
  rail.style.setProperty("--toc-top", `${link.offsetTop}px`);
  rail.style.setProperty("--toc-height", `${link.offsetHeight}px`);
  rail.dataset.ready = "";
  // Scroll only the outline, never the page.
  const above = link.offsetTop - rail.scrollTop;
  if (above < 0 || above + link.offsetHeight > rail.clientHeight)
    rail.scrollTop = link.offsetTop - rail.clientHeight / 2;
}

function schedule() {
  if (rail && !frame) frame = window.requestAnimationFrame(update);
}

export function initTocRail() {
  rail = document.querySelector<HTMLElement>(".toc-rail nav");
  active = undefined;
  sections = [];
  if (!rail) return;
  for (const link of rail.querySelectorAll<HTMLAnchorElement>("a")) {
    const heading = document.getElementById(
      decodeURIComponent(link.hash.slice(1)),
    );
    if (heading) sections.push({ link, heading });
  }
  update();
}

export function registerTocRail() {
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
}
