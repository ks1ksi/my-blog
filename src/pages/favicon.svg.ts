import type { APIRoute } from "astro";
import { markSvg } from "@lib/brand";

// Follows the browser theme so the tab icon never disappears into the tab bar.
const svg = markSvg("auto");

export const GET: APIRoute = () =>
  new Response(svg, { headers: { "Content-Type": "image/svg+xml" } });
