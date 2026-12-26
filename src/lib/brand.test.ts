import { Resvg } from "@resvg/resvg-js";
import { describe, expect, it } from "vitest";
import {
  appIconSvg,
  faviconSvg,
  markSvg,
  SITE_COLORS,
  wordmarkSvg,
} from "./brand";

const raster = (svg: string, width: number) =>
  new Resvg(svg, { fitTo: { mode: "width", value: width } }).render();

describe("site artwork", () => {
  for (const mode of ["light", "dark"] as const) {
    it(`uses the same first letter in the ${mode} header and tab`, () => {
      const icon = raster(markSvg(mode), 64).pixels;
      const word = raster(wordmarkSvg(mode), 256).pixels;
      // The second letter starts at x=63. The first has clear space on both sides.
      for (let y = 0; y < 64; y++) {
        const row = y * 64 * 4;
        expect(word.subarray(4 * row, 4 * row + 63 * 4)).toEqual(
          icon.subarray(row, row + 63 * 4),
        );
      }
    });
  }

  it("draws the tab icon as a brand tile with rounded transparent corners", () => {
    const { pixels } = raster(faviconSvg(), 16);
    const at = (x: number, y: number) =>
      pixels.toString("hex", (y * 16 + x) * 4, (y * 16 + x) * 4 + 4);
    expect(pixels[3]).toBeLessThan(128);
    expect(at(8, 0)).toBe(SITE_COLORS.light.brand.slice(1) + "ff");
    expect(at(6, 8)).toBe(SITE_COLORS.light.bg.slice(1) + "ff");
  });

  it("keeps the maskable icon opaque with the entire letter in the safe circle", () => {
    const { pixels, width } = raster(appIconSvg("maskable"), 512);
    const background = pixels.readUInt32BE(0);
    let maxRadius = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] !== 255) throw new Error("Transparent launcher icon");
      if (pixels.readUInt32BE(i) === background) continue;
      const x = (i / 4) % width;
      const y = Math.floor(i / 4 / width);
      maxRadius = Math.max(
        maxRadius,
        Math.hypot(x + 0.5 - width / 2, y + 0.5 - width / 2),
      );
    }
    expect(maxRadius / width).toBeGreaterThan(0.3);
    expect(maxRadius / width).toBeLessThanOrEqual(0.4);
  });
});
