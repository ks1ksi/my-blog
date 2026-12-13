import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { nightRiverSvg } from "./river-scene";
import { SITE_COLORS, wordmarkSvg } from "@lib/brand";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const OG_BACKGROUND = SITE_COLORS.dark.bg;
export const OG_FOREGROUND = SITE_COLORS.dark.heading;
export const OG_ACCENT = SITE_COLORS.dark.brand;
export const OG_MUTED = SITE_COLORS.dark.muted;

const FONT_DIR = join(
  process.cwd(),
  "node_modules/pretendard/dist/public/static/alternative",
);
const fontPromise = Promise.all([
  readFile(join(FONT_DIR, "Pretendard-Regular.ttf")),
  readFile(join(FONT_DIR, "Pretendard-Bold.ttf")),
]);

type ElementProps = Record<string, unknown>;

export function h(
  type: string,
  props: ElementProps = {},
  ...children: unknown[]
) {
  return {
    type,
    props:
      children.length === 0
        ? props
        : {
            ...props,
            children: children.length === 1 ? children[0] : children,
          },
  };
}

export function svgDataUri(svg: string) {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

/** Keep the surrounding layout stable while using the header's vector lettering. */
export function brandLockup(height: number) {
  const inkHeight = height - 8;
  return h(
    "div",
    { style: { display: "flex", alignItems: "center", height } },
    h("img", {
      src: svgDataUri(wordmarkSvg("dark")),
      width: inkHeight * 4,
      height: inkHeight,
    }),
  );
}

const scene = svgDataUri(nightRiverSvg());
export function riverPreview(width: number) {
  return h("img", {
    src: scene,
    width,
    height: Math.round((width * 98) / 240),
  });
}

/** Full-bleed card with the shared background, laid out as a column. */
export function ogCanvas(padding: string, ...children: unknown[]) {
  return h(
    "div",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxSizing: "border-box",
        width: `${OG_WIDTH}px`,
        height: `${OG_HEIGHT}px`,
        padding,
        backgroundColor: OG_BACKGROUND,
        color: OG_FOREGROUND,
        fontFamily: "Pretendard",
      },
    },
    ...children,
  );
}

export async function renderOgPng(element: unknown) {
  const [regularFont, boldFont] = await fontPromise;
  const svg = await satori(element as Parameters<typeof satori>[0], {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: [
      {
        name: "Pretendard",
        data: regularFont,
        weight: 400,
        style: "normal",
        lang: "ko-KR",
      },
      {
        name: "Pretendard",
        data: boldFont,
        weight: 700,
        style: "normal",
        lang: "ko-KR",
      },
    ],
  });

  return renderSvgPng(svg);
}

export function renderSvgPng(svg: string, width?: number) {
  return new Resvg(svg, {
    fitTo: width ? { mode: "width", value: width } : { mode: "original" },
    logLevel: "error",
  })
    .render()
    .asPng();
}

export function pngResponse(png: Uint8Array) {
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png" },
  });
}
