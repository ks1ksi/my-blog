// The ks1ksi mark: a "k" whose stem carries the flag of a "1".
// Shared by the header, favicons and Open Graph images.
export const BRAND_HANDLE = "ks1ksi";
export const MARK_PATH =
  "M30.5 25.5 L40 19 V81 M40 59 L68 33 M50.5 49.5 L70 81";
export const MARK_STROKE_WIDTH = 10.5;

// Browser chrome and generated images cannot resolve page CSS variables.
// theme-contrast.test.ts checks these values against the site tokens.
export const SITE_COLORS = {
  light: {
    bg: "#ffffff",
    brand: "#3182f6",
    heading: "#191f28",
    muted: "#5e6b7a",
  },
  dark: {
    bg: "#111721",
    brand: "#90c2ff",
    heading: "#f9fafb",
    muted: "#b0b8c1",
  },
} as const;

/** The adaptive favicon also has a static fallback for SVG readers without CSS. */
export function markSvg(mode: keyof typeof SITE_COLORS | "auto", radius = 22) {
  const { bg, brand } = SITE_COLORS[mode === "auto" ? "light" : mode];
  const { dark } = SITE_COLORS;
  const style =
    mode === "auto"
      ? `<style>@media (prefers-color-scheme:dark){rect{fill:${dark.brand}}path{stroke:${dark.bg}}}</style>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${style}<rect width="100" height="100" rx="${radius}" fill="${brand}"/><path d="${MARK_PATH}" fill="none" stroke="${bg}" stroke-width="${MARK_STROKE_WIDTH}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
