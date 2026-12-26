import { closeReaderModal, cycleDialogFocus, showReaderModal } from "./dialog";
import { prefersReducedMotion } from "./motion";

const CLOSE_TIME = 260;
const FLICK = 0.5; // CSS pixels per millisecond

const openSheet = () =>
  document.querySelector<HTMLDialogElement>("dialog.sheet[open]");

function reset(sheet: HTMLDialogElement) {
  delete sheet.dataset.closing;
  delete sheet.dataset.settling;
  sheet.style.removeProperty("--sheet-drag");
}

export function dismissSheet(sheet = openSheet()) {
  if (!sheet || "closing" in sheet.dataset) return;
  const finish = () => {
    if (sheet.hasAttribute("open")) closeReaderModal(sheet);
    reset(sheet);
  };
  if (prefersReducedMotion()) return finish();
  sheet.dataset.settling = "";
  sheet.dataset.closing = "";
  sheet.style.removeProperty("--sheet-drag");
  window.setTimeout(finish, CLOSE_TIME);
}

function drag(event: PointerEvent) {
  const grip = event.target;
  if (!(grip instanceof Element) || !event.isPrimary) return;
  const sheet = grip.closest<HTMLDialogElement>("dialog.sheet[open]");
  if (!sheet || !grip.closest(".sheet-grip") || grip.closest("button, a"))
    return;
  const { pointerId, clientY: startY, timeStamp: startTime } = event;
  const events = new AbortController();
  const options = { signal: events.signal };
  let distance = 0;
  sheet.setPointerCapture(pointerId);
  sheet.addEventListener(
    "pointermove",
    (move) => {
      // Upward pulls resist, since the sheet is already fully open.
      const delta = move.clientY - startY;
      distance = delta < 0 ? delta / 8 : delta;
      sheet.style.setProperty("--sheet-drag", `${distance}px`);
    },
    options,
  );
  const release = (end: PointerEvent) => {
    events.abort();
    const speed = distance / Math.max(1, end.timeStamp - startTime);
    if (distance > sheet.offsetHeight / 3 || (distance > 24 && speed > FLICK)) {
      dismissSheet(sheet);
      return;
    }
    sheet.dataset.settling = "";
    sheet.style.removeProperty("--sheet-drag");
    window.setTimeout(() => {
      if (!("closing" in sheet.dataset)) delete sheet.dataset.settling;
    }, CLOSE_TIME);
  };
  sheet.addEventListener("pointerup", release, options);
  sheet.addEventListener("pointercancel", release, options);
}

/** Returns whether the click belonged to a sheet. */
export function handleSheetClick(event: MouseEvent, target: Element) {
  const opener = target.closest<HTMLElement>("[data-sheet-open]");
  if (opener) {
    const sheet = document.getElementById(opener.dataset.sheetOpen!);
    if (sheet instanceof HTMLDialogElement && !sheet.open) {
      reset(sheet);
      showReaderModal(sheet);
      sheet
        .querySelector("[aria-current]")
        ?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    return true;
  }
  const sheet = openSheet();
  if (!sheet) return false;
  // Following a section link scrolls the page behind the leaving sheet.
  if (target === sheet || target.closest("[data-sheet-close], .sheet a"))
    dismissSheet(sheet);
  return sheet.contains(target) || event.target === sheet;
}

export function registerSheets() {
  document.addEventListener("pointerdown", drag);
  document.addEventListener(
    "cancel",
    (event) => {
      if (!(event.target instanceof HTMLDialogElement)) return;
      if (!event.target.matches(".sheet")) return;
      event.preventDefault();
      dismissSheet(event.target);
    },
    true,
  );
  document.addEventListener("keydown", (event) => {
    const sheet = openSheet();
    if (!sheet) return;
    if (event.key === "Escape" && sheet.hasAttribute("data-fallback-modal"))
      dismissSheet(sheet);
    else cycleDialogFocus(event, sheet);
  });
}
