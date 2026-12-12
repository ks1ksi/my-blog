// CSS-connected faces can become unloaded again during Astro's head swap in
// Chromium. Decode a JS-owned face and retain that exact object through swap.
type PreparedFont = {
  face: FontFace;
  source: HTMLStyleElement;
  detach: () => void;
};
const prepared = new WeakMap<Document, PreparedFont>();
let activeFace: FontFace | undefined;
// A warm download fits in this budget. If the network stalls, the shared face
// keeps Latin and controls stable while the page CSS finishes loading Hangul.
export const FONT_WAIT_MS = 600;

export async function prepareNavigationFont(
  next: Document,
  signal: AbortSignal,
) {
  const source = next.querySelector<HTMLStyleElement>("style[data-page-font]");
  const family = source?.dataset.pageFont;
  const href = source?.textContent?.match(/url\("([^"]+)"\)/)?.[1];
  const range = source?.textContent?.match(/unicode-range:([^}]+)/)?.[1];
  if (
    !source ||
    !family ||
    !href ||
    !range ||
    signal.aborted ||
    typeof FontFace === "undefined" ||
    typeof document.fonts?.add !== "function" ||
    typeof document.fonts.delete !== "function"
  )
    return;

  let face: FontFace;
  try {
    face = new FontFace(family, `url(${JSON.stringify(href)})`, {
      style: "normal",
      weight: "45 920",
      display: "swap",
      unicodeRange: range,
    });
  } catch {
    // Partial CSS Font Loading implementations may reject variable descriptors.
    return;
  }
  // Keep the outgoing page's font and geometry untouched while loading.
  let cancelWait: (ready: boolean) => void = () => {};
  const cancelled = new Promise<boolean>((resolve) => (cancelWait = resolve));
  const detach = () => signal.removeEventListener("abort", discard);
  const discard = () => {
    prepared.delete(next);
    detach();
    cancelWait(false);
  };
  signal.addEventListener("abort", discard, { once: true });
  // Font failure must never trap navigation or leave a hidden screen.
  const timeout = window.setTimeout(() => cancelWait(false), FONT_WAIT_MS);
  try {
    if ((await Promise.race([face.load(), cancelled])) && !signal.aborted) {
      prepared.set(next, { face, source, detach });
      return;
    }
  } catch {
    // CSS and the platform fallback remain available.
  } finally {
    window.clearTimeout(timeout);
  }
  discard();
}

export function commitNavigationFont(next: Document) {
  const font = prepared.get(next);
  const previous = activeFace;
  activeFace = undefined;
  if (font) {
    font.detach();
    prepared.delete(next);
    try {
      document.fonts.add(font.face);
      // Only remove the CSS declaration after the decoded face is registered.
      font.source.textContent = "";
      activeFace = font.face;
    } catch {
      // Some WebViews expose a read-only or partial FontFaceSet.
    }
  }
  if (previous) {
    try {
      document.fonts.delete(previous);
    } catch {
      /* Never interrupt the swap. */
    }
  }
}
