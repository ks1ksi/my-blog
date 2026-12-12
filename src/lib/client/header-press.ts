// Replacing a pressed control between pointerdown and pointerup cancels
// its click, even when the same element is moved into the incoming header.
let pending: Promise<void> | undefined;

export function trackHeaderPress(event: PointerEvent) {
  if (
    !event.isPrimary ||
    event.button !== 0 ||
    !(event.target instanceof Element) ||
    !event.target.closest(".site-header a, .site-header button")
  )
    return;

  const { pointerId } = event;
  const press = new Promise<void>((resolve) => {
    const release = (end?: PointerEvent) => {
      if (end && end.pointerId !== pointerId) return;
      window.clearTimeout(timer);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      // Let the browser dispatch its click before replacing the control.
      window.setTimeout(resolve, 0);
    };
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    // A long press, lost pointer or interrupted tab cannot stall navigation.
    const timer = window.setTimeout(release, 500);
  });
  pending = press;
  void press.then(() => {
    if (pending === press) pending = undefined;
  });
}

export const pendingHeaderPress = () => pending;
