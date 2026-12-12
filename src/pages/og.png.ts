import type { APIRoute } from "astro";
import { SITE } from "@consts";
import {
  brandLockup,
  h,
  OG_ACCENT,
  OG_MUTED,
  ogCanvas,
  pngResponse,
  renderOgPng,
  riverPreview,
} from "@lib/og";

export const GET: APIRoute = async () =>
  pngResponse(
    await renderOgPng(
      ogCanvas(
        "64px 72px 74px",
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            },
          },
          brandLockup(56, 38),
          h(
            "div",
            { style: { display: "flex", color: OG_MUTED, fontSize: 28 } },
            new URL(SITE.URL).hostname,
          ),
        ),
        h(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            },
          },
          h(
            "div",
            { style: { display: "flex", flexDirection: "column", gap: 16 } },
            h(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "baseline",
                  fontSize: 80,
                  fontWeight: 700,
                  letterSpacing: "-0.04em",
                },
              },
              SITE.AUTHOR,
              h("div", {
                style: {
                  display: "flex",
                  width: 12,
                  height: 12,
                  marginLeft: 6,
                  backgroundColor: OG_ACCENT,
                },
              }),
            ),
            h(
              "div",
              { style: { display: "flex", color: OG_MUTED, fontSize: 34 } },
              "소프트웨어 엔지니어링 기록",
            ),
          ),
          riverPreview(594),
        ),
        h(
          "div",
          { style: { display: "flex", color: OG_ACCENT, fontSize: 28 } },
          "컴퓨터 과학　·　알고리즘　·　커리어　·　회고와 일상",
        ),
      ),
    ),
  );
