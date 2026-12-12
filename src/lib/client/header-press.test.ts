// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pendingHeaderPress, trackHeaderPress } from "./header-press";

function press(target: string, id = 1) {
  document.querySelector(target)!.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      button: 0,
      pointerId: id,
      isPrimary: true,
    }),
  );
}

function release(type = "pointerup", id = 1) {
  window.dispatchEvent(new PointerEvent(type, { pointerId: id }));
}

describe("header presses during navigation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML =
      '<header class="site-header"><button><svg></svg></button></header><main><a>Read</a></main>';
    document.addEventListener("pointerdown", trackHeaderPress, true);
  });
  afterEach(async () => {
    document.removeEventListener("pointerdown", trackHeaderPress, true);
    await vi.runAllTimersAsync();
    vi.useRealTimers();
  });
  it("waits through the click task, ignoring unrelated pointers and page links", async () => {
    press("main a");
    expect(pendingHeaderPress()).toBeUndefined();
    press("svg");
    const pending = pendingHeaderPress();
    expect(pending).toBeInstanceOf(Promise);
    release("pointerup", 2);
    await vi.advanceTimersByTimeAsync(40);
    expect(pendingHeaderPress()).toBe(pending);
    release();
    expect(pendingHeaderPress()).toBe(pending);
    await vi.advanceTimersByTimeAsync(5);
    expect(pendingHeaderPress()).toBeUndefined();
  });
  it("recovers after cancellation or a lost pointer", async () => {
    press("button");
    release("pointercancel");
    await vi.advanceTimersByTimeAsync(5);
    expect(pendingHeaderPress()).toBeUndefined();
    press("button");
    await vi.advanceTimersByTimeAsync(501);
    expect(pendingHeaderPress()).toBeUndefined();
  });
});
