import { expect, it } from "vitest";
import { buildToc } from "./table-of-contents";

it("respects document order when a new section skips a heading level", () => {
  const headings = [2, 3, 4, 2, 4, 3, 2].map((depth, i) => ({
    depth,
    slug: String(i),
    text: String(i),
  }));
  const [first, second, third] = buildToc(headings);
  expect(first.subheadings[0].subheadings.map((h) => h.slug)).toEqual(["2"]);
  expect(second.subheadings.map((h) => h.slug)).toEqual(["4", "5"]);
  expect(third.subheadings).toEqual([]);
  expect(headings[0]).not.toHaveProperty("subheadings");
});

it("allows a first heading deeper than h2 and resets its descendants", () => {
  const tree = buildToc(
    [3, 4, 2, 5].map((depth, i) => ({
      depth,
      slug: String(i),
      text: String(i),
    })),
  );
  expect(tree.map((h) => h.subheadings[0].slug)).toEqual(["1", "3"]);
});
