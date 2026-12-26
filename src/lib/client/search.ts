import { cycleDialogFocus, showReaderModal, closeReaderModal } from "./dialog";
import { createRetryableLoader } from "./retryable-loader";
import { trackSearchViewport } from "./search-viewport";

const loadPagefindUi = createRetryableLoader(() => import("../pagefind-ui"));
let searchTrigger: HTMLElement | null = null;
let openAttempt = 0;
let unbindSearch: (() => void) | undefined;
let stopTrackingViewport: (() => void) | undefined;

export function getSearchDialog() {
  return document.querySelector<HTMLDialogElement>("#search-dialog");
}

function getSearchInput(dialog = getSearchDialog()) {
  return dialog?.querySelector<HTMLInputElement>("#search input[type='text']");
}

function updateSearchStatus(
  dialog: HTMLDialogElement,
  state: "loading" | "error" | "ready",
) {
  const status = dialog.querySelector<HTMLElement>("#search-load-status")!;
  status.hidden = state === "ready";
  status.setAttribute("role", state === "error" ? "alert" : "status");
  const message = status.querySelector("p");
  if (message) {
    message.textContent =
      state === "error"
        ? "검색을 불러오지 못했습니다. 연결을 확인하고 다시 시도해 주세요. 계속 실패하면 페이지를 새로고침해 주세요."
        : "검색을 불러오는 중…";
  }
  const retry = status.querySelector<HTMLButtonElement>("#search-retry");
  if (retry) retry.hidden = state !== "error";
  const reload = status.querySelector<HTMLButtonElement>("#search-reload");
  if (reload) reload.hidden = state !== "error";
  const search = dialog.querySelector<HTMLElement>("#search");
  search?.setAttribute("aria-busy", String(state === "loading"));
}

export async function openSearch(trigger?: HTMLElement) {
  const dialog = getSearchDialog();
  if (!dialog) return;

  if (!dialog.hasAttribute("open")) {
    // Pointer activation does not focus buttons in Safari. Remember the
    // explicit opener, while keyboard shortcuts keep their existing focus.
    searchTrigger =
      trigger ??
      (document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);
    stopTrackingViewport?.();
    stopTrackingViewport = trackSearchViewport(dialog);
    showReaderModal(dialog);
  }

  unbindSearch?.();
  unbindSearch = undefined;
  const attempt = ++openAttempt;
  const isCurrent = () =>
    attempt === openAttempt &&
    dialog.isConnected &&
    dialog.hasAttribute("open") &&
    dialog === getSearchDialog();
  // iOS needs synchronous focus to open its keyboard. On WebKit a recently
  // navigated page can then drop focus to the body as the dialog first paints.
  // Recover that one loss only, never a Tab, a closed dialog or another app.
  const input = getSearchInput(dialog);
  input?.focus({ preventScroll: true });
  const openedAt = performance.now();
  input?.addEventListener(
    "blur",
    (event) => {
      if (
        event.relatedTarget ||
        !isCurrent() ||
        performance.now() - openedAt > 150
      )
        return;
      window.requestAnimationFrame(() => {
        if (
          isCurrent() &&
          document.hasFocus() &&
          document.activeElement === document.body
        )
          input.focus({ preventScroll: true });
      });
    },
    { once: true },
  );
  updateSearchStatus(dialog, "loading");

  const onError = () => {
    if (!isCurrent()) return;
    unbindSearch?.();
    unbindSearch = undefined;
    updateSearchStatus(dialog, "error");
    dialog.querySelector<HTMLButtonElement>("#search-retry")?.focus();
  };
  try {
    const { ensurePagefindUi } = await loadPagefindUi();
    if (!isCurrent()) return;
    const bind = await ensurePagefindUi();
    if (!isCurrent() || !bind) return;
    updateSearchStatus(dialog, "ready");
    unbindSearch = bind(onError);
  } catch {
    onError();
  }
}

export function finishSearchClose({ restoreFocus = true } = {}) {
  // The native close event is queued after closeSearch already cleaned up.
  if (!searchTrigger && !stopTrackingViewport) {
    // Navigation may begin between close and its deferred focus recovery.
    if (!restoreFocus) ++openAttempt;
    return;
  }
  const dialog = getSearchDialog();
  const trigger = searchTrigger;
  searchTrigger = null;
  // Invalidates pending imports, stylesheet loads and scheduled focus callbacks.
  const attempt = ++openAttempt;
  stopTrackingViewport?.();
  stopTrackingViewport = undefined;
  unbindSearch?.();
  unbindSearch = undefined;
  const input = getSearchInput();
  if (input) input.value = "";
  if (restoreFocus && trigger?.isConnected) {
    trigger.focus();
    // Native dialog teardown can settle focus after the synchronous close.
    // Recover only a lost focus, never a newer open, navigation, or user choice.
    window.requestAnimationFrame(() => {
      if (
        attempt !== openAttempt ||
        !dialog?.isConnected ||
        dialog.hasAttribute("open") ||
        dialog !== getSearchDialog() ||
        !trigger.isConnected ||
        !document.hasFocus()
      )
        return;
      const focused = document.activeElement;
      if (
        focused === document.body ||
        focused === document.documentElement ||
        (focused && dialog.contains(focused))
      ) {
        trigger.focus();
      }
    });
  }
}

export function closeSearch({ restoreFocus = true } = {}) {
  const dialog = getSearchDialog();
  if (dialog?.hasAttribute("open")) closeReaderModal(dialog);
  finishSearchClose({ restoreFocus });
}

// A search started while the next document was loading belongs to the new
// page. Keep its in-flight stylesheet, input selection and modal focus.
export function swapWithSearch(next: Document, swap: () => void) {
  const dialog = getSearchDialog();
  if (!dialog?.hasAttribute("open")) return swap();

  const styles = document.getElementById("search-font-styles");
  if (styles instanceof HTMLLinkElement)
    next.head.append(styles.cloneNode(false));
  const focused = document.activeElement;
  swap();

  if (getSearchDialog() !== dialog) return;
  if (!searchTrigger?.isConnected)
    searchTrigger =
      [
        ...document.querySelectorAll<HTMLElement>(
          "#magnifying-glass, [data-search-open]",
        ),
      ].find((node) => node.getClientRects().length) ?? null;
  // Routers fall back to detaching persisted elements in browsers without
  // moveBefore. A reattached dialog can stay open outside the top layer.
  if (dialog.hasAttribute("data-fallback-modal")) {
    document.body.dataset.dialogFallback = dialog.id;
  } else if (!CSS.supports("selector(:modal)") || !dialog.matches(":modal")) {
    if (dialog.hasAttribute("open")) closeReaderModal(dialog);
    showReaderModal(dialog);
  }
  if (focused instanceof HTMLElement && dialog.contains(focused))
    focused.focus({ preventScroll: true });
}

export function handleSearchKey(event: KeyboardEvent) {
  const dialog = getSearchDialog();
  if (!dialog?.hasAttribute("open")) return false;
  if (event.key !== "Escape") return cycleDialogFocus(event, dialog);
  if (event.isComposing) return false;
  // We close and restore focus ourselves. Do not also let the native Escape
  // default action close the dialog or apply its own focus restoration.
  event.preventDefault();
  closeSearch();
  return true;
}

export function handleSearchClose(event: Event) {
  const dialog = getSearchDialog();
  // A queued close event from an earlier open must not cancel a new opening.
  if (event.target === dialog && !dialog?.hasAttribute("open"))
    finishSearchClose();
}

export function handleSearchPreloadIntent(event: Event) {
  if (
    event.target instanceof Element &&
    event.target.closest("#magnifying-glass, [data-search-open]")
  ) {
    // Speculative loading must never leak an unhandled rejection. A real open
    // retries failed imports/styles and presents an actionable error if needed.
    void loadPagefindUi()
      .then(({ ensurePagefindUi }) => ensurePagefindUi())
      .catch(() => {});
  }
}
