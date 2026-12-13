import type { APIRoute } from "astro";
import { appIconSvg } from "@lib/brand";
import { pngResponse, renderSvgPng } from "@lib/og";

export const GET: APIRoute = () => pngResponse(renderSvgPng(appIconSvg(), 180));
