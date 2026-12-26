import { giscusThemeUrl } from "../giscus-theme";
import { animateThemeChange } from "./motion";
import { readPreference, writePreference } from "./storage";

type ThemePreference = "light" | "dark" | "system";
const THEME_STORAGE_KEY = "theme";

function getStoredTheme(): ThemePreference {
  const theme = readPreference("local", THEME_STORAGE_KEY);
  return theme === "light" || theme === "dark" ? theme : "system";
}

function shouldUseDarkTheme(theme = getStoredTheme()) {
  return (
    theme === "dark" ||
    (theme === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches)
  );
}

function syncGiscusTheme() {
  const frame = document.querySelector<HTMLIFrameElement>(".giscus-frame");
  const theme = giscusThemeUrl(
    document.documentElement.classList.contains("dark"),
  );
  frame?.contentWindow?.postMessage(
    { giscus: { setConfig: { theme } } },
    "https://giscus.app",
  );
}

function applyTheme(dark: boolean, target: Document = document) {
  target.documentElement.classList.toggle("dark", dark);
  const color = target.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  const content = color?.dataset[dark ? "dark" : "light"];
  // Browsers repaint their address bar whenever this changes, so leave an
  // equal value alone.
  if (color && content && color.content !== content) color.content = content;
  if (target === document) syncGiscusTheme();
}

function updateThemeControl(target: Document = document) {
  const theme = getStoredTheme();
  for (const button of target.querySelectorAll<HTMLButtonElement>(
    "[data-theme-value]",
  )) {
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.themeValue === theme),
    );
  }
}

function closeThemePicker() {
  const picker = document.getElementById("theme-picker");
  if (!picker) return;
  if (typeof picker.hidePopover === "function") picker.hidePopover();
  else {
    picker.removeAttribute("data-expanded");
    document
      .getElementById("theme-toggle")
      ?.setAttribute("aria-expanded", "false");
  }
}

// Older embedded browsers treat popover and popovertarget as inert attributes.
export function registerThemeControls() {
  window.addEventListener("storage", (event) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null)
      initializeTheme();
  });
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener?.("change", handleSystemThemeChange);

  if (typeof HTMLElement.prototype.showPopover === "function") return;
  const dismissOutside = (event: Event) => {
    if (
      event.target instanceof Element &&
      !event.target.closest("#theme-picker, #theme-toggle")
    ) {
      closeThemePicker();
    }
  };
  document.addEventListener("focusin", dismissOutside);
  document.addEventListener("click", (event) => {
    const toggle =
      event.target instanceof Element && event.target.closest("#theme-toggle");
    const picker = document.getElementById("theme-picker");
    if (toggle && picker) {
      const expanded = picker.toggleAttribute("data-expanded");
      toggle.setAttribute("aria-expanded", String(expanded));
      if (expanded) picker.querySelector("button")?.focus();
    } else dismissOutside(event);
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.key === "Escape" &&
      document.querySelector("#theme-picker[data-expanded]")
    ) {
      closeThemePicker();
      document.getElementById("theme-toggle")?.focus();
    }
  });
}

export function initializeTheme() {
  prepareTheme(document);
}

export function prepareTheme(target: Document) {
  applyTheme(shouldUseDarkTheme(), target);
  updateThemeControl(target);
  const picker = target.getElementById("theme-picker");
  if (picker && typeof picker.showPopover !== "function") {
    picker.removeAttribute("popover");
    target
      .getElementById("theme-toggle")
      ?.setAttribute(
        "aria-expanded",
        String(picker.hasAttribute("data-expanded")),
      );
  }
}

export function selectTheme(button: HTMLButtonElement) {
  const theme = button.dataset.themeValue;
  if (theme !== "light" && theme !== "dark" && theme !== "system") return;

  writePreference("local", THEME_STORAGE_KEY, theme);
  animateThemeChange();
  applyTheme(shouldUseDarkTheme(theme));
  updateThemeControl();
  closeThemePicker();
  document.querySelector<HTMLButtonElement>("#theme-toggle")?.focus();
}

export function handleSystemThemeChange(event: MediaQueryListEvent) {
  if (getStoredTheme() !== "system") return;
  animateThemeChange();
  applyTheme(event.matches);
  updateThemeControl();
}
