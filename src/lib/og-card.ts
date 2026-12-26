import { createHash } from "node:crypto";
import { SITE } from "../consts.ts";
import { SITE_COLORS, wordmarkSvg } from "./brand.ts";
import { nightRiverSvg } from "./river-scene.ts";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const PADDING = { top: 60, side: 72, bottom: 52 };
const POST_RIVER_WIDTH = 600;
const LINE_HEIGHT = 1.2;
const { bg, heading, muted } = SITE_COLORS.dark;

type Style = Record<string, string | number>;

function box(style: Style, ...children: unknown[]) {
  return {
    type: "div",
    props: {
      style: { display: "flex", ...style },
      children: children.length === 1 ? children[0] : children,
    },
  };
}

function image(svg: string, width: number, height: number) {
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
  return { type: "img", props: { src, width, height } };
}

const riverHeight = (width: number) => Math.round((width * 98) / 240);

function titleText(text: string, fontSize: number) {
  return box(
    {
      fontSize,
      fontWeight: 700,
      lineHeight: LINE_HEIGHT,
      letterSpacing: "-0.025em",
      wordBreak: "keep-all",
      overflowWrap: "break-word",
    },
    text,
  );
}

/** Text on top, with the wordmark and the river along the bottom edge. */
function card(riverWidth: number, ...text: unknown[]) {
  return box(
    {
      flexDirection: "column",
      justifyContent: "space-between",
      boxSizing: "border-box",
      width: OG_WIDTH,
      height: OG_HEIGHT,
      padding: `${PADDING.top}px ${PADDING.side}px ${PADDING.bottom}px`,
      backgroundColor: bg,
      color: heading,
      fontFamily: "Pretendard",
    },
    box({ flexDirection: "column" }, ...text),
    box(
      { alignItems: "flex-end", justifyContent: "space-between" },
      image(wordmarkSvg("dark"), 256, 64),
      image(nightRiverSvg(), riverWidth, riverHeight(riverWidth)),
    ),
  );
}

export function homeCard() {
  return card(
    700,
    titleText(SITE.AUTHOR, 112),
    box(
      { marginTop: 16, color: muted, fontSize: 44 },
      "소프트웨어 엔지니어링 기록",
    ),
  );
}

/** Pick the largest size whose estimated lines stay above the river. */
export function titleFontSize(title: string) {
  const room =
    OG_HEIGHT - PADDING.top - PADDING.bottom - riverHeight(POST_RIVER_WIDTH);
  let ems = 0;
  for (const char of title) ems += /[ -~]/.test(char) ? 0.56 : 0.87;
  const fits = (size: number) => {
    const lines = Math.floor(room / (size * LINE_HEIGHT));
    // Unbroken words leave some of each wrapped line empty.
    const usable = (OG_WIDTH - 2 * PADDING.side) * (lines > 1 ? 0.85 : 1);
    return ems * size <= lines * usable;
  };
  return [104, 88, 75, 64, 56].find(fits) ?? 48;
}

export function postCard(postTitle: string) {
  const title = (
    postTitle.length > 92 ? `${postTitle.slice(0, 89)}...` : postTitle
  ).replace(/([A-Za-z0-9])-([A-Za-z0-9])/g, "$1‑$2");
  return card(POST_RIVER_WIDTH, titleText(title, titleFontSize(title)));
}

// Messengers cache previews by URL, so any visible change needs a new one.
function versioned(path: string, element: unknown) {
  const revision = createHash("sha256")
    .update(JSON.stringify(element))
    .digest("hex")
    .slice(0, 10);
  return `${path}?v=${revision}`;
}

export const homeOgImagePath = () => versioned("/og.png", homeCard());
export const postOgImagePath = (id: string, title: string) =>
  versioned(`/og/blog/${id}.png`, postCard(title));
