import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { OG_HEIGHT, OG_WIDTH } from "@lib/og-card";

const FONT_DIR = join(
  process.cwd(),
  "node_modules/pretendard/dist/public/static/alternative",
);
const fontPromise = Promise.all([
  readFile(join(FONT_DIR, "Pretendard-Regular.ttf")),
  readFile(join(FONT_DIR, "Pretendard-Bold.ttf")),
]);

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
