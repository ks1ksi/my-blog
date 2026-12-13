import type { APIRoute } from "astro";
import { APP_ICONS, BRAND_HANDLE, brandAssetPath } from "@lib/brand";

export const GET: APIRoute = () =>
  new Response(
    JSON.stringify({
      name: BRAND_HANDLE,
      short_name: BRAND_HANDLE,
      display: "browser",
      icons: APP_ICONS.map(({ name, size, purpose }) => ({
        src: brandAssetPath(`/icons/${name}.png`),
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    }),
    { headers: { "Content-Type": "application/manifest+json" } },
  );
