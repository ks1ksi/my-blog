// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spies = vi.hoisted(() => ({
  search: vi.fn(),
  reset: vi.fn(),
  engine: vi.fn(),
}));
vi.mock("./pagefind-engine", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./pagefind-engine")>()),
  loadPagefindEngine: Object.assign(spies.engine, { reset: spies.reset }),
}));

function finishStyles() {
  const link = document.getElementById("search-font-styles")!;
  Object.defineProperty(link, "sheet", { value: {}, configurable: true });
  link.dispatchEvent(new Event("load"));
}

const fixture = `<div id="search"><input type="text"><button id="search-clear"></button>
<div class="search-drawer"><p id="search-summary"></p><ul id="search-results"></ul>
<button id="search-more"></button></div></div>`;
const input = () => document.querySelector("input")!;
const hit = (title: string, excerpt = "내용", url = "/blog/test/") => ({
  data: async () => ({ url, meta: { title }, excerpt }),
});

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.spyOn(HTMLLinkElement.prototype, "href", "set").mockImplementation(
    () => {},
  );
  vi.clearAllMocks();
  spies.engine.mockResolvedValue({ search: spies.search });
  spies.search.mockResolvedValue({ results: [hit("검색 결과")] });
  document.head.innerHTML = "";
  document.body.innerHTML = fixture;
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function start(onError = vi.fn()) {
  const { ensurePagefindUi } = await import("./pagefind-ui");
  const pending = ensurePagefindUi();
  finishStyles();
  const bind = await pending;
  return bind!(onError);
}

async function type(term: string) {
  input().value = term;
  input().dispatchEvent(new Event("input"));
  await vi.advanceTimersByTimeAsync(150);
}

describe("Pagefind across navigation and text composition", () => {
  it("keeps the initial input and restores a removed font stylesheet", async () => {
    const field = input();
    field.value = "한글";
    const stop = await start();
    await vi.advanceTimersByTimeAsync(150);
    expect(spies.search).toHaveBeenCalledWith("한글");
    stop();
    document.head.innerHTML = "";
    const finish = await start();
    expect(input()).toBe(field);
    expect(document.querySelectorAll("#search-font-styles")).toHaveLength(1);
    await type("결과");
    expect(spies.search).toHaveBeenCalledTimes(2);
    finish();
  });

  it("shares a single stylesheet across concurrent opens", async () => {
    const { ensurePagefindUi } = await import("./pagefind-ui");
    const pending = [ensurePagefindUi(), ensurePagefindUi()];
    finishStyles();
    expect((await Promise.all(pending)).every(Boolean)).toBe(true);
    expect(document.querySelectorAll("#search-font-styles")).toHaveLength(1);
  });

  it("discards interrupted opens and results after a root replacement", async () => {
    const { ensurePagefindUi } = await import("./pagefind-ui");
    const pending = ensurePagefindUi();
    document.body.innerHTML = fixture;
    finishStyles();
    expect(await pending).toBeNull();
    const stop = await start();
    const typing = type("old");
    document.body.innerHTML = fixture;
    await typing;
    expect(document.querySelector("#search-results")?.textContent).toBe("");
    stop();
  });

  it("delays the query until IME composition finishes, normalizing Hangul", async () => {
    const stop = await start();
    input().dispatchEvent(new Event("compositionstart"));
    await type("ㅎ");
    await type("한".normalize("NFD"));
    expect(spies.search).not.toHaveBeenCalled();
    input().dispatchEvent(new Event("compositionend"));
    await vi.advanceTimersByTimeAsync(150);
    expect(spies.search).toHaveBeenCalledExactlyOnceWith("한");
    stop();
  });

  it("searches when typing pauses on a syllable that is still composing", async () => {
    const stop = await start();
    input().dispatchEvent(new Event("compositionstart"));
    await type("회ㄱ");
    await vi.advanceTimersByTimeAsync(300);
    expect(spies.search).toHaveBeenLastCalledWith("회");
    await type("회고");
    await vi.advanceTimersByTimeAsync(300);
    expect(spies.search).toHaveBeenLastCalledWith("회고");
    stop();
  });

  it("keeps earlier results in place but never opens them for a newer query", async () => {
    const stop = await start();
    await type("old");
    const link = document.querySelector<HTMLAnchorElement>(".search-result")!;
    const opened = vi.fn((event: Event) => event.preventDefault());
    link.addEventListener("click", opened);
    input().value = "new";
    input().dispatchEvent(new Event("input"));
    expect(link.isConnected).toBe(true);
    const enter = () =>
      input().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    enter();
    expect(opened).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(150);
    expect(link.isConnected).toBe(false);
    expect(document.querySelectorAll(".search-result")).toHaveLength(1);
    await type("");
    expect(document.querySelector(".search-result")).toBeNull();
    stop();
  });

  it("ignores slow responses after another query or close", async () => {
    let finish!: (data: unknown) => void;
    spies.search.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const stop = await start();
    await type("old");
    await type("new");
    finish({ results: [hit("outdated")] });
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelector(".search-result strong")?.textContent).toBe(
      "검색 결과",
    );
    stop();
    await type("closed");
    expect(spies.search).toHaveBeenCalledTimes(2);
    expect(document.querySelector(".search-result")).toBeNull();
  });

  it("renders safe text and highlights, including snippets that contain code", async () => {
    spies.search.mockResolvedValueOnce({
      results: [
        hit(
          "<strong>title</strong>",
          "<mark>vector&lt;int&gt;</mark><img src=x> &amp;",
        ),
      ],
    });
    const stop = await start();
    await type("vector");
    expect(document.querySelector("mark")?.textContent).toBe("vector<int>");
    expect(document.querySelector("img")).toBeNull();
    expect(document.querySelector("strong")?.textContent).toBe(
      "<strong>title</strong>",
    );
    expect(document.querySelector(".search-excerpt")?.textContent).toContain(
      "<img src=x> &",
    );
    stop();
  });

  it("reports fragment failures, then resets the failed engine on retry", async () => {
    spies.search.mockResolvedValueOnce({
      results: [
        {
          data: async () => {
            throw new Error("offline");
          },
        },
      ],
    });
    const onError = vi.fn();
    const stop = await start(onError);
    await type("test");
    expect(onError).toHaveBeenCalledOnce();
    stop();
    const retry = await start();
    expect(spies.reset).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(150);
    expect(document.querySelector(".search-result")).not.toBeNull();
    retry();
  });

  it("rejects links outside the blog", async () => {
    spies.search.mockResolvedValueOnce({
      results: [hit("bad", "text", "https://example.org/blog/")],
    });
    const onError = vi.fn();
    const stop = await start(onError);
    await type("query");
    expect(onError).toHaveBeenCalledOnce();
    expect(document.querySelector("a")).toBeNull();
    stop();
  });
});
describe("stripLeadingTitle", () => {
  it("drops the title that opens an excerpt", async () => {
    const { stripLeadingTitle } = await import("./pagefind-ui");
    expect(
      stripLeadingTitle(
        "백준 1753번 최단경로 최단경로 (<mark>다익스트라</mark>). 백준",
        "백준 1753번 최단경로",
      ),
    ).toBe("최단경로 (<mark>다익스트라</mark>). 백준");
  });

  it("follows the title through highlighted words", async () => {
    const { stripLeadingTitle } = await import("./pagefind-ui");
    expect(
      stripLeadingTitle(
        "그래프 <mark>최단경로</mark> 정리. 알고리즘 정리",
        "그래프 최단경로 정리",
      ),
    ).toBe("알고리즘 정리");
  });

  it("keeps excerpts that start elsewhere or contain only the title", async () => {
    const { stripLeadingTitle } = await import("./pagefind-ui");
    expect(stripLeadingTitle("본문 중간의 <mark>문장</mark>", "제목")).toBe(
      "본문 중간의 <mark>문장</mark>",
    );
    expect(stripLeadingTitle("제목", "제목")).toBe("제목");
  });
});
