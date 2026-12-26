import { SITE_LOCALE, SITE_TIME_ZONE } from "../config/site.mjs";

const dateFormatter = new Intl.DateTimeFormat(SITE_LOCALE, {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: SITE_TIME_ZONE,
});
const longDateFormatter = new Intl.DateTimeFormat(SITE_LOCALE, {
  year: "numeric",
  month: "long",
  day: "numeric",
  timeZone: SITE_TIME_ZONE,
});
const shortDateFormatter = new Intl.DateTimeFormat(SITE_LOCALE, {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  timeZone: SITE_TIME_ZONE,
});
const yearFormatter = new Intl.DateTimeFormat("en", {
  year: "numeric",
  timeZone: SITE_TIME_ZONE,
});

type DatedEntry = { id: string; data: { date: Date } };

export function comparePublicationOrder(a: DatedEntry, b: DatedEntry) {
  const newestFirst = b.data.date.getTime() - a.data.date.getTime();
  if (newestFirst) return newestFirst;

  // Preserve the published archive's lexical slug order at the RSS cutoff.
  // Filesystem order and locale-aware sorting can change which posts appear.
  const left = a.id.normalize("NFC");
  const right = b.id.normalize("NFC");
  return left < right ? -1 : left > right ? 1 : 0;
}

export function formatDate(date: Date) {
  return dateFormatter.format(date);
}

// An edit on the publication day, or a mistaken earlier date, is not news to readers.
export function getVisibleUpdate(date: Date, updatedDate?: Date | null) {
  return updatedDate &&
    updatedDate > date &&
    formatDate(updatedDate) !== formatDate(date)
    ? updatedDate
    : undefined;
}

export function formatLongDate(date: Date) {
  return longDateFormatter.format(date);
}

export function getSiteYear(date: Date) {
  return yearFormatter.format(date);
}

export function formatShortDate(date: Date) {
  return shortDateFormatter
    .formatToParts(date)
    .filter(({ type }) => type === "year" || type === "month" || type === "day")
    .map(({ value }) => value)
    .join(".");
}
