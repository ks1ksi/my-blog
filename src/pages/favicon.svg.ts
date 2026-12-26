import type { APIRoute } from "astro";
import { faviconSvg } from "@lib/brand";

// A tile with its own background, so the icon never disappears into the tab bar.
const svg = faviconSvg();

export const GET: APIRoute = () =>
  new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
