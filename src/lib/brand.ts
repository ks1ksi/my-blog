import { createHash } from "node:crypto";

// The flag of the 1 and the stem of the k form a single silhouette.
export const BRAND_HANDLE = "ks1ksi";
export const MARK_VIEW_BOX = "0 0 64 64";
export const MARK_PATH =
  "M5 15.9Q5 13.6 7.4 12.2L23.8 3.2Q25.7 2.2 27 2.2H28.3Q31.4 2.2 31.4 5.7V34.1Q31.4 36.5 33 34.6L41.6 25Q43.8 22.5 46.4 22.5H54.4C58.5 22.5 60.2 26.8 57.5 29.9L47.5 40.7Q46.5 41.8 47.5 43L59.1 55.7C61.3 58.3 59.5 62 55.9 62H44.8Q42.2 62 40.1 59.2L33.2 50.7Q31.4 48.6 31.4 51V58Q31.4 62 27.4 62H18.9Q15 62 15 58V20L9.5 22.9Q5 25.3 5 20Z";

// Custom lettering shares one 64-unit grid with the icon. Both k stems
// run from y=2.2 to y=62, irrespective of installed fonts and hinting.
const S =
  "M38.8 34.4H31.6C29.3 34.4 28.3 32.8 26.9 31.9C25.6 31 24.1 30.3 21.1 30.3C18.6 30.3 16.2 31.1 16.2 33.2C16.2 35.3 18.2 35.9 21.3 36.5L28 37.7C37.3 39.2 42.4 42.9 42.4 49.7C42.4 58.9 33.4 63 21.4 63C9.9 63 2.2 59.3 .6 52.8Q-.3 49.2 3.5 49.2H11.9C14.1 49.2 14.6 50.3 16.4 51.9C17.9 53 20 53.3 22.2 53.3C25.2 53.3 27.3 52.4 27.3 50.6C27.3 49 25.6 48 21.9 47.4L15 46.3C5.7 44.7 1.7 40.7 1.7 34.8C1.7 26 10.5 21.4 21.7 21.4C31.3 21.4 39.9 24.8 41.2 31Q42.1 34.4 38.8 34.4Z";
const ONE =
  "M1 16Q1 13.7 3.4 12.3L19.8 3.3Q21.7 2.2 23 2.2H24.3Q27.4 2.2 27.4 5.7V58Q27.4 62 23.4 62H14.9Q11 62 11 58V20L5.5 22.9Q1 25.3 1 20Z";
const K =
  "M0 5.5Q0 2.2 3.2 2.2H12.5Q16 2.2 16 5.5V34.1Q16 36.5 17.6 34.6L26.2 25Q28.4 22.5 31 22.5H39C43.1 22.5 44.8 26.8 42.1 29.9L32.1 40.7Q31.1 41.8 32.1 43L43.7 55.7C45.9 58.3 44.1 62 40.5 62H29.4Q26.8 62 24.7 59.2L17.8 50.7Q16 48.6 16 51V58Q16 62 12 62H4Q0 62 0 58Z";
const I =
  "M0 26.5Q0 22.5 4 22.5H12Q16 22.5 16 26.5V58Q16 62 12 62H4Q0 62 0 58Z M-.5 9A8.5 8.5 0 1 1 16.5 9A8.5 8.5 0 1 1 -.5 9";
export const WORDMARK_VIEW_BOX = "0 0 256 64";
export const LETTERS = [
  { x: 63, path: S },
  { x: 107, path: ONE },
  { x: 142, path: K },
  { x: 189, path: S },
  { x: 236, path: I },
] as const;

// Browser chrome and generated images cannot resolve page CSS variables.
// theme-contrast.test.ts checks these values against the site tokens.
export const SITE_COLORS = {
  light: {
    bg: "#fcfcfd",
    brand: "#5650c8",
    heading: "#17171c",
    muted: "#62636d",
  },
  dark: {
    bg: "#0c0c0e",
    brand: "#a9a4f7",
    heading: "#f7f7f9",
    muted: "#9a9ba7",
  },
} as const;

function svg(content: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="${MARK_VIEW_BOX}">${content}</svg>`;
}

/** The adaptive favicon has a navy fallback for SVG readers without CSS. */
export function markSvg(mode: keyof typeof SITE_COLORS | "auto") {
  const { brand } = SITE_COLORS[mode === "auto" ? "light" : mode];
  const style =
    mode === "auto"
      ? `<style>@media (prefers-color-scheme:dark){path{fill:${SITE_COLORS.dark.brand}}}</style>`
      : "";
  return svg(`${style}<path fill="${brand}" d="${MARK_PATH}"/>`);
}

export function wordmarkSvg(mode: keyof typeof SITE_COLORS) {
  const { heading, brand } = SITE_COLORS[mode];
  const letters = LETTERS.map(
    ({ x, path }) => `<path transform="translate(${x} 0)" d="${path}"/>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="64" viewBox="${WORDMARK_VIEW_BOX}" fill="${heading}"><path fill="${brand}" d="${MARK_PATH}"/>${letters}</svg>`;
}

// The launcher supplies the corner shape. Keep the maskable version inside
// the centered circle of radius 40% so cropping preserves both tips.
export function appIconSvg(purpose: "any" | "maskable" = "any") {
  const { bg, brand } = SITE_COLORS.light;
  const transform =
    purpose === "maskable"
      ? "translate(12 12) scale(.625)"
      : "translate(8 8) scale(.75)";
  return svg(
    `<rect width="64" height="64" fill="${brand}"/><path fill="${bg}" transform="${transform}" d="${MARK_PATH}"/>`,
  );
}

export const APP_ICONS = [
  { name: "icon-192", size: 192, purpose: "any" },
  { name: "icon-512", size: 512, purpose: "any" },
  { name: "maskable-512", size: 512, purpose: "maskable" },
] as const;

// Refresh cached images when the artwork changes. Preserve the conventional
// unversioned files for clients that discover them directly.
const revision = createHash("sha256")
  .update(markSvg("auto"))
  .update(wordmarkSvg("dark"))
  .update(appIconSvg())
  .update(appIconSvg("maskable"))
  .digest("hex")
  .slice(0, 10);

export function brandAssetPath(path: string) {
  return `${path}?v=${revision}`;
}
