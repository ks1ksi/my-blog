import { expect, it } from "vitest";
import { activeIndex } from "./toc-rail";

it("follows the last heading above the reading line", () => {
  expect(activeIndex([200, 600, 900], 100)).toBe(0);
  expect(activeIndex([-300, 99, 500], 100)).toBe(1);
  expect(activeIndex([-900, -500, -20], 100)).toBe(2);
});
