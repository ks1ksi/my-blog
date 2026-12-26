import type { APIRoute } from "astro";
import { pngResponse, renderOgPng } from "@lib/og";
import { homeCard } from "@lib/og-card";

export const GET: APIRoute = async () =>
  pngResponse(await renderOgPng(homeCard()));
