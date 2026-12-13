// Mobile keyboards can resize/pan the visual viewport without changing dvh.
// Older webviews only report window resizes. Listen while the dialog is open.
export function trackSearchViewport(dialog: HTMLDialogElement) {
  const viewport = window.visualViewport;
  const target = viewport ?? window;

  const update = () => {
    const height = viewport?.height ?? window.innerHeight;
    dialog.toggleAttribute("data-compact", height < 265);
    if (!viewport) return;
    dialog.toggleAttribute(
      "data-panned",
      viewport.offsetTop > 0 || viewport.height + 32 < window.innerHeight,
    );
    dialog.style.setProperty(
      "--search-viewport-height",
      `${viewport.height}px`,
    );
    dialog.style.setProperty(
      "--search-viewport-top",
      `${Math.max(0, viewport.offsetTop)}px`,
    );
  };

  update();
  target.addEventListener("resize", update);
  viewport?.addEventListener("scroll", update);

  return () => {
    target.removeEventListener("resize", update);
    viewport?.removeEventListener("scroll", update);
    dialog.removeAttribute("data-compact");
    dialog.removeAttribute("data-panned");
    dialog.style.removeProperty("--search-viewport-height");
    dialog.style.removeProperty("--search-viewport-top");
  };
}
