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
