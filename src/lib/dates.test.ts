import { describe, expect, it } from "vitest";
import {
  comparePublicationOrder,
  formatDate,
  formatLongDate,
  formatShortDate,
  getSiteYear,
  getVisibleUpdate,
} from "./dates";
import { cardSummary, readingTime } from "./utils";

describe("publication order", () => {
  const post = (id: string, date = "2023-07-02") => ({
    id,
    data: { date: new Date(date) },
  });

  it("keeps the published order when many posts share the RSS cutoff", () => {
    const posts = [
      post("백준-1588번"),
      post("2022-성균관대학교"),
      post("백준-10986번"),
      post("bulk-insert"),
      post("2022-skku"),
      post("백준--2261번"),
      post("newer", "2023-07-03"),
      post("archive", "2023-07-01"),
    ];
    const ordered = posts.sort(comparePublicationOrder).map(({ id }) => id);
    expect(ordered).toEqual([
      "newer",
      "2022-skku",
      "2022-성균관대학교",
      "bulk-insert",
      "백준--2261번",
      "백준-10986번",
      "백준-1588번",
      "archive",
    ]);
  });

  it("compares composed and decomposed slugs consistently", () => {
    const decomposed = post("한글".normalize("NFD"));
    expect(comparePublicationOrder(decomposed, post("한글"))).toBe(0);
    expect(comparePublicationOrder(decomposed, post("가나다"))).toBe(1);
  });
});

describe("Korean site dates", () => {
  it("uses the same KST date and year across UTC year boundaries", () => {
    const newYear = new Date("2025-12-31T15:00:00.000Z");
    expect(formatShortDate(newYear)).toBe("2026.01.01");
    expect(getSiteYear(newYear)).toBe("2026");
    expect(formatDate(newYear)).toBe("2026년 1월 1일");
    expect(formatLongDate(newYear)).toBe("2026년 1월 1일");
    expect(getSiteYear(new Date("2025-12-31T14:59:59.999Z"))).toBe("2025");
  });

  it("retains the calendar day of date-only frontmatter", () => {
    expect(formatDate(new Date("2024-02-29"))).toBe("2024년 2월 29일");
  });
});

describe("visible update date", () => {
  const date = new Date("2026-01-01");

  it("shows an update made on a later day", () => {
    const updated = new Date("2026-01-02");
    expect(getVisibleUpdate(date, updated)).toBe(updated);
  });

  it("stays hidden when empty, on the same KST day or before publication", () => {
    expect(getVisibleUpdate(date)).toBeUndefined();
    expect(getVisibleUpdate(date, null)).toBeUndefined();
    expect(getVisibleUpdate(date, date)).toBeUndefined();
    expect(
      getVisibleUpdate(date, new Date("2026-01-01T14:59:59.999Z")),
    ).toBeUndefined();
    expect(getVisibleUpdate(date, new Date("2025-12-31"))).toBeUndefined();
  });
});

describe("reading time", () => {
  it("uses a Korean label and a minimum of one minute", () => {
    expect(readingTime("")).toBe("1분 분량");
    expect(readingTime("단어 ".repeat(201))).toBe("2분 분량");
  });

  it("does not count embedded images or fenced code as prose", () => {
    expect(
      readingTime("```ts\n" + "code ".repeat(600) + "\n```\n![[image.png]]"),
    ).toBe("1분 분량");
  });
});

describe("card summary", () => {
  it("drops a first sentence that only restates the title", () => {
    expect(
      cardSummary("2023 회고. 교육봉사와 여행을 돌아본 글.", "2023 회고"),
    ).toBe("교육봉사와 여행을 돌아본 글.");
    expect(
      cardSummary(
        "OSTEP Segmentation 정리. 세그먼트 배치를 설명한다.",
        "OSTEP 16 Segmentation",
      ),
    ).toBe("세그먼트 배치를 설명한다.");
  });

  it("keeps descriptions that start with content", () => {
    const text = "트리에서 최솟값을 구한다. 구간을 나눈다.";
    expect(cardSummary(text, "세그먼트 트리")).toBe(text);
    expect(cardSummary("한 문장뿐인 요약.", "제목")).toBe("한 문장뿐인 요약.");
  });
});
