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
