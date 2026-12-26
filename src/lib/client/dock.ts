import { EASE, prefersReducedMotion } from "./motion";

const indicator = () => document.querySelector<HTMLElement>(".dock-indicator");

/** Call before the swap. The result slides the new page's marker into place. */
export function trackDockIndicator() {
  const from = indicator()?.getBoundingClientRect();
  return () => {
    const marker = indicator();
    if (!from?.width || !marker || prefersReducedMotion()) return;
    const distance = from.left - marker.getBoundingClientRect().left;
    if (!distance || typeof marker.animate !== "function") return;
    marker.animate(
      [{ transform: `translateX(${distance}px)` }, { transform: "none" }],
      { duration: 300, easing: EASE },
    );
  };
}
