import { expect, it } from "vitest";
import { postOgImagePath, titleFontSize } from "./og-card";

it("shrinks long titles to keep them above the river", () => {
  expect(titleFontSize("백준 1992번 쿼드트리")).toBe(104);
  const long = titleFontSize("가나다라 마바사 ".repeat(8));
  expect(long).toBeLessThan(75);
  expect(long).toBeGreaterThanOrEqual(48);
});

it("gives a share image a new URL only when its card changes", () => {
  const path = postOgImagePath("a", "제목");
  expect(path).toMatch(/^\/og\/blog\/a\.png\?v=[0-9a-f]{10}$/);
  expect(postOgImagePath("a", "제목")).toBe(path);
  expect(postOgImagePath("a", "새 제목")).not.toBe(path);
});
