// Astro stores traversals in sessionStorage. Keep the router's own history
// entry usable when storage is blocked. Chromium can snapshot it before
// pagehide, especially on a pull-to-refresh immediately after scrolling.
export function saveReloadPosition() {
  try {
    const state = history.state;
    if (!Number.isFinite(state?.index)) return;
    const scrollX = Math.max(0, window.scrollX);
    const scrollY = Math.max(0, window.scrollY);
    if (state.scrollX === scrollX && state.scrollY === scrollY) return;
    history.replaceState({ ...state, scrollX, scrollY }, "");
  } catch {
    // A document may already be inactive. Native restoration still applies.
  }
}
