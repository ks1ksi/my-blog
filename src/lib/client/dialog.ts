// Some embedded browsers parse <dialog> but lack the modal API. In that
// case keep the existing form and use an overlay with explicit focus handling.
export function showReaderModal(dialog: HTMLDialogElement) {
  if (
    typeof dialog.showModal === "function" &&
    typeof dialog.close === "function"
  ) {
    dialog.showModal();
    dialog.addEventListener("focusout", recoverBlockedFocus);
    return;
  }
  dialog.setAttribute("open", "");
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("data-fallback-modal", "");
  document.body.dataset.dialogFallback = dialog.id;
  document.addEventListener("focusin", containFallbackFocus);
}

// WebKit can blur a control before rejecting focus on the inert background.
// Wait for focus to settle and respect a new selection or a switch to another app.
function recoverBlockedFocus(this: HTMLDialogElement, event: FocusEvent) {
  const previous = event.target;
  if (
    !this.open ||
    !(previous instanceof HTMLElement) ||
    !(event.relatedTarget instanceof HTMLElement) ||
    this.contains(event.relatedTarget)
  )
    return;
  window.requestAnimationFrame(() => {
    if (
      this.open &&
      this.isConnected &&
      this.contains(previous) &&
      document.hasFocus() &&
      document.activeElement === document.body
    )
      previous.focus({ preventScroll: true });
  });
}

function containFallbackFocus(event: FocusEvent) {
  const dialog = document.querySelector<HTMLElement>(
    "dialog[data-fallback-modal]",
  );
  if (
    dialog &&
    event.target instanceof Node &&
    !dialog.contains(event.target)
  ) {
    // The zoom button may still be hidden while the original is loading.
    const target = dialog.querySelector<HTMLElement>(
      "input:enabled, [data-close]",
    );
    target?.focus({ preventScroll: true });
  }
}

export function closeReaderModal(dialog: HTMLDialogElement) {
  if (!dialog.hasAttribute("data-fallback-modal")) {
    dialog.close();
    return;
  }
  for (const attribute of ["open", "role", "aria-modal", "data-fallback-modal"])
    dialog.removeAttribute(attribute);
  if (document.body.dataset.dialogFallback === dialog.id)
    delete document.body.dataset.dialogFallback;
  document.removeEventListener("focusin", containFallbackFocus);
  // Mirror the deferred native event, including a possible immediate reopen.
  queueMicrotask(() => dialog.dispatchEvent(new Event("close")));
}

// Native modal dialogs make the background inert, but Tab may still leave
// the document or skip buttons depending on browser keyboard preferences.
export function cycleDialogFocus(
  event: KeyboardEvent,
  dialog: HTMLDialogElement,
) {
  if (event.key !== "Tab" || event.altKey || event.metaKey || event.ctrlKey)
    return false;
  const targets = Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'a[href], button:enabled, input:enabled, [tabindex="0"]',
    ),
  ).filter((node) => node.tabIndex >= 0 && node.getClientRects().length);
  const index = targets.findIndex((node) => node === document.activeElement);
  const next = event.shiftKey
    ? index <= 0
      ? targets.length - 1
      : index - 1
    : (index + 1) % targets.length;
  if (!targets[next]) return false;
  event.preventDefault();
  targets[next].focus();
  return true;
}
