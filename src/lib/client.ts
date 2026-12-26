import { initBlogIndexState, restoreBlogIndexState } from "./blog-index-state";
import { registerFontRecovery } from "./client/font-recovery";
import { pendingHeaderPress, trackHeaderPress } from "./client/header-press";
import { saveReloadPosition } from "./client/scroll-restoration";
import { enhanceCodeBlocks, copyCode } from "./client/code-copy";
import {
  loadStoredPage,
  registerPrefetch,
  warmVisibleLinks,
} from "./client/prefetch";
import {
  prepareDisclosure,
  classifyNavigation,
  showNavigationProgress,
  smoothInPageLink,
} from "./client/motion";
import { trackDockIndicator } from "./client/dock";
import { initReading, registerReading } from "./client/reading";
import { handleSheetClick, registerSheets } from "./client/sheet";
import {
  prepareNavigationFont,
  commitNavigationFont,
} from "./client/navigation-font";
import {
  restoreTableOfContentsState,
  storeTableOfContentsState,
} from "./client/disclosures";
import {
  closeSearch,
  getSearchDialog,
  handleSearchClose,
  handleSearchKey,
  handleSearchPreloadIntent,
  openSearch,
  swapWithSearch,
} from "./client/search";
import {
  registerThemeControls,
  initializeTheme,
  prepareTheme,
  selectTheme,
} from "./client/theme";

declare global {
  interface Window {
    __ks1ksiBlogUi?: { registered: boolean };
  }
}

const EDITABLE_SELECTOR = [
  "input",
  "textarea",
  "select",
  "[contenteditable='']",
  "[contenteditable='true']",
  "[contenteditable='plaintext-only']",
].join(", ");

function initializePage() {
  initializeTheme();
  restoreTableOfContentsState();
  initBlogIndexState();
  enhanceCodeBlocks();
  initReading();
}

function handleDocumentClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return;

  if (handleSheetClick(event, event.target)) return;

  const themeButton =
    event.target.closest<HTMLButtonElement>("[data-theme-value]");
  if (themeButton) {
    selectTheme(themeButton);
    return;
  }

  const copyButton = event.target.closest<HTMLButtonElement>(".copy-code");
  if (copyButton) {
    event.preventDefault();
    void copyCode(copyButton);
    return;
  }

  const searchButton = event.target.closest<HTMLButtonElement>(
    "#magnifying-glass, [data-search-open], #search-retry",
  );
  if (searchButton) {
    event.preventDefault();
    void openSearch(searchButton);
    return;
  }

  if (event.target.closest("#search-reload")) {
    event.preventDefault();
    window.location.reload();
    return;
  }

  if (event.target.closest("#search-close")) {
    event.preventDefault();
    closeSearch();
    return;
  }

  const summary = event.target.closest("summary");
  if (summary) {
    prepareDisclosure(event, summary);
    return;
  }

  if (event.target.closest(".search-result, .search-shortcuts a")) {
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey)
      closeSearch({ restoreFocus: false });
    return;
  }

  const dialog = getSearchDialog();
  if (
    dialog?.hasAttribute("open") &&
    (event.target === dialog ||
      (dialog.hasAttribute("data-fallback-modal") &&
        event.target === document.body))
  )
    closeSearch();
}

function handleDocumentKeydown(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || handleSearchKey(event))
    return;
  if (
    event.target instanceof Element &&
    event.target.closest(EDITABLE_SELECTOR)
  )
    return;

  if (document.querySelector("dialog[open]")) return;
  const isSlashShortcut =
    event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey;
  const isSearchShortcut =
    (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
  if (!isSlashShortcut && !isSearchShortcut) return;

  event.preventDefault();
  void openSearch();
}

let navigation = "across";
let browserAnimated = false;

export function registerGlobalUi() {
  window.__ks1ksiBlogUi ??= { registered: false };
  if (window.__ks1ksiBlogUi.registered) return;
  window.__ks1ksiBlogUi.registered = true;

  window.addEventListener("beforeunload", saveReloadPosition);
  window.addEventListener(
    "popstate",
    (event) => (browserAnimated = event.hasUAVisualTransition),
    true,
  );
  document.addEventListener("pointerdown", trackHeaderPress, true);
  document.addEventListener("click", smoothInPageLink, true);
  document.addEventListener("click", handleDocumentClick);
  document.addEventListener("toggle", storeTableOfContentsState, true);
  document.addEventListener("keydown", handleDocumentKeydown);
  document.addEventListener("pointerover", handleSearchPreloadIntent);
  document.addEventListener("focusin", handleSearchPreloadIntent);
  document.addEventListener("astro:after-swap", initializeTheme);
  // The attribute starts the settling motion in motion.css. A back swipe that
  // the browser already animated must not move twice.
  document.addEventListener("astro:after-swap", () => {
    document.documentElement.dataset.navigation = navigation;
    initReading();
  });
  document.addEventListener("astro:before-preparation", (event) => {
    // Dismiss the old page's dialog now. History can update the URL well
    // before the DOM swaps, during which the reader can start a new search.
    closeSearch({ restoreFocus: false });
    navigation = browserAnimated
      ? "across"
      : classifyNavigation(event.from, event.to, event.direction);
    browserAnimated = false;
    showNavigationProgress(event.sourceElement, event.signal);
    const load = event.loader;
    event.loader = async () => {
      const stored = event.formData
        ? undefined
        : await loadStoredPage(event.to);
      if (event.signal.aborted) return;
      if (stored) event.newDocument = stored;
      else await load();
      if (!event.defaultPrevented && !event.signal.aborted) {
        await prepareNavigationFont(event.newDocument, event.signal);
        if (!event.signal.aborted) await pendingHeaderPress();
      }
    };
  });
  document.addEventListener("astro:before-swap", (event) => {
    // The router replaces root attributes before restoring scroll. Keep the
    // incoming document in the chosen theme throughout that synchronous swap.
    prepareTheme(event.newDocument);
    // Restore disclosure layout before the router restores its scroll position.
    restoreBlogIndexState(event.newDocument);
    restoreTableOfContentsState(event.newDocument);
    const swap = event.swap;
    event.swap = () => {
      commitNavigationFont(event.newDocument);
      const settleDock = trackDockIndicator();
      swapWithSearch(event.newDocument, swap);
      settleDock();
    };
  });
  document.addEventListener("astro:page-load", initializePage);
  document.addEventListener("astro:page-load", warmVisibleLinks);
  document.addEventListener("close", handleSearchClose, true);
  registerFontRecovery();
  registerPrefetch();
  registerThemeControls();
  registerReading();
  registerSheets();
  initializePage();
}
