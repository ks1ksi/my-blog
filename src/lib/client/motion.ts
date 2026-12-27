const SMOOTH_SCROLL_LIMIT = 1200;
const THEME_CHANGE_TIME = 300;
let scrollTimer: number | undefined;
let themeTimer: number | undefined;

export function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

function stopSmoothScroll() {
  window.clearTimeout(scrollTimer);
  delete document.documentElement.dataset.smoothScroll;
}

// Runs in the capture phase, before the router follows the fragment. The
// attribute never outlives one jump, so history traversal stays immediate.
export function smoothInPageLink(event: MouseEvent) {
  if (!(event.target instanceof Element) || !isPlainClick(event)) return;
  if (!event.target.closest('a[href^="#"]:not(.skip-link)')) return;
  document.documentElement.dataset.smoothScroll = "";
  window.clearTimeout(scrollTimer);
  scrollTimer = window.setTimeout(stopSmoothScroll, SMOOTH_SCROLL_LIMIT);
  document.addEventListener("scrollend", stopSmoothScroll, { once: true });
}

export function animateThemeChange() {
  const root = document.documentElement;
  root.dataset.themeChanging = "";
  window.clearTimeout(themeTimer);
  themeTimer = window.setTimeout(
    () => delete root.dataset.themeChanging,
    THEME_CHANGE_TIME,
  );
}

// Called before the browser toggles the clicked <details>.
export function prepareDisclosure(event: MouseEvent, summary: Element) {
  const details = summary.parentElement;
  if (!(details instanceof HTMLDetailsElement)) return;
  if (details.matches(".year-section")) {
    toggleYear(event, details, summary);
    return;
  }
  if (!("animate" in details.dataset)) {
    details.dataset.animate = "";
    // Commit the closed height so the first toggle has a starting point.
    void details.offsetHeight;
  }
}

export const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const folds = new WeakMap<HTMLDetailsElement, Animation>();

function toggleYear(
  event: MouseEvent,
  details: HTMLDetailsElement,
  summary: Element,
) {
  const list = details.querySelector<HTMLElement>(".post-list");
  if (!list) return;
  const heading = summary.getBoundingClientRect();
  const closing = details.open && !("folding" in details.dataset);

  // A pinned year heading can be closed from the middle of its list. Keep
  // that heading under the pointer instead of landing somewhere below it.
  if (closing && details.getBoundingClientRect().top < heading.top - 1) {
    event.preventDefault();
    folds.get(details)?.cancel();
    details.open = false;
    window.scrollBy({
      top: details.getBoundingClientRect().top - heading.top,
      behavior: "instant",
    });
    return;
  }
  if (prefersReducedMotion() || typeof list.animate !== "function") return;

  event.preventDefault();
  const current = details.open ? list.offsetHeight : 0;
  folds.get(details)?.cancel();
  details.open = true;
  details.toggleAttribute("data-folding", closing);
  // Only the part on screen moves, so a year with 100 posts unfolds at the
  // same speed as a year with two.
  const room = Math.max(0, window.innerHeight - heading.bottom);
  const height = Math.min(list.offsetHeight, room);
  const from = Math.min(current, height);
  const frame = (size: number, opacity: number) => ({
    height: `${size}px`,
    minHeight: "0",
    paddingBlock: "0",
    overflowY: "clip",
    opacity,
  });
  const animation = list.animate(
    closing
      ? [frame(from, 1), frame(0, 0)]
      : [frame(from, from ? 1 : 0), frame(height, 1)],
    { duration: closing ? 200 : 260, easing: EASE },
  );
  folds.set(details, animation);
  animation.onfinish = () => {
    if (closing) details.open = false;
    delete details.dataset.folding;
  };
}

// A press is acknowledged at once even when the next page is still loading.
export function showNavigationProgress(
  source: Element | undefined,
  signal: AbortSignal,
) {
  const row = source?.closest<HTMLElement>(
    ".post-tag, .post-card, .tag-index a",
  );
  const progress = document.createElement("div");
  progress.className = "navigation-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.append(progress);
  if (row) row.dataset.pending = "";
  // A completed swap discards both with the old body.
  signal.addEventListener(
    "abort",
    () => {
      progress.remove();
      if (row) delete row.dataset.pending;
    },
    { once: true },
  );
}

/** Opening a page moves forward, leaving it moves back, tabs stay level. */
export function classifyNavigation(from: URL, to: URL, direction: string) {
  const depth = ({ pathname }: URL) =>
    pathname === "/" ? 0 : pathname.split("/").filter(Boolean).length - 1;
  const change = depth(to) - depth(from);
  if (change) return change > 0 ? "deeper" : "back";
  if (depth(to) === 0) return "across";
  return direction === "back" ? "back" : "deeper";
}
