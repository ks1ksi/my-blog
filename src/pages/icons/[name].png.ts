import type { APIRoute, GetStaticPaths } from "astro";
import { APP_ICONS, appIconSvg } from "@lib/brand";
import { pngResponse, renderSvgPng } from "@lib/og";

export const getStaticPaths: GetStaticPaths = () =>
  APP_ICONS.map(({ name, size, purpose }) => ({
    params: { name },
    props: { size, purpose },
  }));

export const GET: APIRoute<{
  size: number;
  purpose: "any" | "maskable";
}> = ({ props }) =>
  pngResponse(renderSvgPng(appIconSvg(props.purpose), props.size));
