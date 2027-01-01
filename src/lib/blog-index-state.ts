import { readPreference, writePreference } from "./client/storage";

const YEAR_STORAGE_KEY = "blog:open-years";

function readStoredYears() {
  try {
    const value = readPreference("session", YEAR_STORAGE_KEY);
    if (!value) {
      return null;
    }

    const years = JSON.parse(value);
    return Array.isArray(years) ? new Set(years.map(String)) : null;
  } catch {
    return null;
  }
}

export function restoreBlogIndexState(root = document) {
  const storedYears = readStoredYears();
  if (!storedYears) return;

  for (const details of root.querySelectorAll<HTMLDetailsElement>(
    "[data-year-details]",
  )) {
    const year = details.dataset.year;
    details.open = Boolean(year && storedYears.has(year));
  }
}

// A reload restores the scroll position while reopened years are still
// closed. If the short page cut it off, continue to the saved position. With
// few posts in the newest years that page may not scroll at all.
function restoreWithScroll() {
  const root = document.documentElement;
  const height = root.scrollHeight;
  const cutOff = window.scrollY + innerHeight >= height - 1;
  restoreBlogIndexState();
  const saved: unknown = history.state?.scrollY;
  if (!cutOff || root.scrollHeight <= height) return;
  if (typeof saved === "number" && saved > window.scrollY)
    window.scrollTo({ top: saved, behavior: "instant" });
}

export function initBlogIndexState() {
  restoreWithScroll();
  const yearDetails = Array.from(
    document.querySelectorAll<HTMLDetailsElement>("[data-year-details]"),
  );

  const writeStoredYears = () => {
    const openYears = yearDetails
      .filter((details) => details.open)
      .map((details) => details.dataset.year)
      .filter(Boolean);

    writePreference("session", YEAR_STORAGE_KEY, JSON.stringify(openYears));
  };

  yearDetails.forEach((details) => {
    if (details.dataset.yearStateBound === "true") {
      return;
    }

    details.dataset.yearStateBound = "true";
    details.addEventListener("toggle", writeStoredYears);
  });
}
