import dynamicFonts from "../../styles/search-fonts.css?url";
import { ensureStylesheet } from "./stylesheet";

export const loadDynamicFonts = () =>
  ensureStylesheet("search-font-styles", dynamicFonts);

// Both the background page and the search UI can request characters outside
// the current subset. Fetch the original unicode ranges when a subset failed,
// including failures before the deferred client script ran.
export function registerFontRecovery() {
  const fonts = document.fonts;
  if (!fonts || !fonts[Symbol.iterator]) return;
  const recover = () => {
    for (const face of fonts) {
      if (face.status === "error" && face.family.includes("Seungil Sans")) {
        // The OS fallback stays readable when the entire origin is offline.
        void loadDynamicFonts().catch(() => {});
        break;
      }
    }
  };
  fonts.addEventListener?.("loadingerror", recover);
  document.addEventListener("astro:page-load", recover);
  recover();
}
