import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SITE_COLORS } from "./brand";

const css = readFileSync(
  new URL("../styles/tokens.css", import.meta.url),
  "utf8",
);
const backgrounds = [
  "bg",
  "surface",
  "surface-muted",
  "accent-subtle",
  "accent-active",
];
const textRoles = ["text", "text-strong", "muted", "accent", "visited"];

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((position) => {
    const value = parseInt(hex.slice(position, position + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(left: string, right: string) {
  const values = [luminance(left), luminance(right)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

function tokens(block: string, prefix = "color") {
  const pattern = new RegExp(`--${prefix}-([\\w-]+):\\s*(#[a-f\\d]{6});`, "gi");
  return Object.fromEntries(
    [...block.matchAll(pattern)].map((match) => [match[1], match[2]]),
  );
}

for (const mode of ["light", "dark"] as const) {
  const theme = mode === "dark" ? ".dark" : ":root";
  const block = css.slice(css.indexOf(`${theme} {`)).split("}")[0];
  const colors = tokens(block);
  describe(`${mode} contrast tokens`, () => {
    it("matches the browser tint, mark and share cards to the page", () => {
      expect(SITE_COLORS[mode]).toEqual({
        bg: colors.bg,
        brand: colors.brand,
        heading: colors["text-strong"],
        muted: colors.muted,
      });
      expect(colors["header-bg"]).toBe(colors.bg);
      expect(contrast(colors.brand, colors.bg)).toBeGreaterThanOrEqual(3);
    });

    it("keeps the comment frame and primary action in sync", () => {
      const url = new URL(`../../public/giscus/${mode}.css`, import.meta.url);
      const comments = tokens(readFileSync(url, "utf8"));
      expect(comments).toMatchObject({
        "canvas-default": colors.bg,
        "fg-default": colors.text,
        "fg-muted": colors.muted,
        "accent-fg": colors.accent,
        "accent-emphasis": colors.accent,
        "accent-subtle": colors["accent-subtle"],
        "btn-selected-bg": colors["accent-active"],
        "btn-primary-bg": colors.accent,
        "btn-primary-text": colors.bg,
      });
      expect(
        contrast(
          comments["btn-primary-text"],
          comments["btn-primary-hover-bg"],
        ),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps syntax highlighting readable on the code surface", () => {
      const { background, ...syntax } = tokens(block, "astro-code");
      expect(syntax).toHaveProperty("foreground");
      for (const [name, value] of Object.entries(syntax)) {
        expect(contrast(value, background), name).toBeGreaterThanOrEqual(4.5);
      }
    });

    for (const background of backgrounds) {
      it(`keeps normal text readable on ${background}`, () => {
        for (const role of textRoles) {
          expect(
            contrast(colors[role], colors[background]),
            `${role} on ${background}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      });
      it(`keeps focus and interactive boundaries visible on ${background}`, () => {
        for (const role of ["focus", "border-strong"]) {
          expect(
            contrast(colors[role], colors[background]),
            `${role} on ${background}`,
          ).toBeGreaterThanOrEqual(3);
        }
      });
    }
  });
}
