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
  if (!("animate" in details.dataset)) {
    details.dataset.animate = "";
    // Commit the closed height so the first toggle has a starting point.
    void details.offsetHeight;
  }

  // A pinned year heading can be closed from the middle of its list. Keep
  // that heading under the pointer instead of landing somewhere below it.
  if (!details.open || !details.matches(".year-section")) return;
  const pinnedAt = summary.getBoundingClientRect().top;
  if (details.getBoundingClientRect().top >= pinnedAt - 1) return;
  event.preventDefault();
  details.open = false;
  window.scrollBy({
    top: details.getBoundingClientRect().top - pinnedAt,
    behavior: "instant",
  });
}

// A press is acknowledged at once even when the next page is still loading.
export function showNavigationProgress(
  source: Element | undefined,
  signal: AbortSignal,
) {
  const row = source?.closest<HTMLElement>(".post-card, .tag-index a");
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
