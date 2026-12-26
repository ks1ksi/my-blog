import type { MarkdownHeading } from "astro";

export interface ContentsHeading extends MarkdownHeading {
  subheadings: ContentsHeading[];
}

/** Nest under the nearest preceding shallower heading, even if a level was skipped. */
export function buildToc(headings: readonly MarkdownHeading[]) {
  const roots: ContentsHeading[] = [];
  const chain: ContentsHeading[] = [];
  for (const current of headings) {
    const heading: ContentsHeading = { ...current, subheadings: [] };
    while (chain.length && chain.at(-1)!.depth >= current.depth) chain.pop();
    (chain.at(-1)?.subheadings ?? roots).push(heading);
    chain.push(heading);
  }
  return roots;
}

/** Two levels for compact outlines beside or below the article. */
export function flattenToc(headings: readonly MarkdownHeading[]) {
  return buildToc(headings).flatMap((heading) => [
    { ...heading, nested: false },
    ...heading.subheadings.map((child) => ({ ...child, nested: true })),
  ]);
}
