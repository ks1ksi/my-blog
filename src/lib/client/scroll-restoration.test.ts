import { afterEach, describe, expect, it, vi } from "vitest";
import { saveReloadPosition } from "./scroll-restoration";

function setup(state: unknown, scrollY = 480) {
  const replace = vi.fn();
  vi.stubGlobal("history", { state, replaceState: replace });
  vi.stubGlobal("window", { scrollX: -1, scrollY });
  return replace;
}

afterEach(() => vi.unstubAllGlobals());

describe("reload position without access to session storage", () => {
  it.each([0, 480, 480.5, -70])(
    "saves the final viewport at %i on the existing router entry",
    (scrollY) => {
      const state = {
        index: 2,
        sequence: "abcd",
        scrollX: 0,
        scrollY: 1200,
        custom: "preserve",
      };
      const replace = setup(state, scrollY);
      saveReloadPosition();
      expect(replace).toHaveBeenCalledExactlyOnceWith(
        { ...state, scrollY: Math.max(0, scrollY) },
        "",
      );
    },
  );
  it.each([
    undefined,
    null,
    {},
    { index: "0" },
    { index: 0, scrollX: 0, scrollY: 480 },
  ])("ignores foreign or up-to-date entries (%o)", (state) => {
    const replace = setup(state);
    saveReloadPosition();
    expect(replace).not.toHaveBeenCalled();
  });
  it("leaves restoration to the browser if unloading already made the document inactive", () => {
    setup({ index: 0 }).mockImplementation(() => {
      throw new DOMException("Inactive", "SecurityError");
    });
    expect(saveReloadPosition).not.toThrow();
  });
});
