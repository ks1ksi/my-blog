import { loadDynamicFonts } from "./client/font-recovery";
import {
  loadPagefindEngine,
  withDeadline,
  type SearchHit,
} from "./pagefind-engine";

/**
 * Drop the post title from the start of a search excerpt. Pagefind indexes the
 * title as part of the page, so an early match would otherwise repeat the
 * result heading right under it.
 */
export function stripLeadingTitle(excerpt: string, title: string) {
  const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
  const target = normalize(title);
  if (!target) return excerpt;

  let plain = "";
  let index = 0;
  while (index < excerpt.length) {
    if (excerpt[index] === "<") {
      const end = excerpt.indexOf(">", index);
      if (end < 0) return excerpt;
      index = end + 1;
      continue;
    }

    plain += excerpt[index];
    index += 1;
    const seen = normalize(plain);
    if (seen === target) {
      const rest = excerpt
        .slice(index)
        .replace(/^(<\/mark>)+/, "")
        .replace(/^[\s.:·-]+/, "");
      return rest || excerpt;
    }
    if (!target.startsWith(seen)) return excerpt;
  }

  return excerpt;
}

const PAGE_SIZE = 8;
const entities: Record<string, string> = {
  "&lt;": "<",
  "&gt;": ">",
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
};

// Index excerpts can contain HTML examples from source code. Only Pagefind's
// explicit highlights become elements, everything else stays plain text.
function appendExcerpt(parent: HTMLElement, excerpt: string) {
  const parts = excerpt.split(/<mark>(.*?)<\/mark>/gs);
  for (const [i, part] of parts.entries()) {
    const text = part.replace(
      /&(?:lt|gt|amp|quot|#39);/g,
      (match) => entities[match],
    );
    if (i % 2) {
      const mark = document.createElement("mark");
      mark.textContent = text;
      parent.append(mark);
    } else parent.append(text);
  }
}

async function resultElement(hit: SearchHit) {
  const { url, meta, excerpt } = await hit.data();
  const target = new URL(url, location.origin);
  if (
    target.origin !== location.origin ||
    !target.pathname.startsWith("/blog/")
  )
    throw new Error("Invalid search result URL");

  const li = document.createElement("li");
  const link = document.createElement("a");
  link.className = "search-result";
  link.tabIndex = 0;
  link.href = target.href;
  const title = document.createElement("strong");
  title.textContent = meta.title || decodeURIComponent(target.pathname);
  const description = document.createElement("span");
  description.className = "search-excerpt";
  appendExcerpt(description, stripLeadingTitle(excerpt, title.textContent));
  link.append(title, description);
  li.append(link);
  return li;
}

let resetOnRetry = false;

function bindSearch(
  root: HTMLElement,
  engine: Awaited<ReturnType<typeof loadPagefindEngine>>,
  onError: () => void,
) {
  const input = root.querySelector("input")!;
  const list = root.querySelector("#search-results")!;
  const summary = root.querySelector("#search-summary")!;
  const drawer = root.querySelector(".search-drawer")!;
  const clear = root.querySelector<HTMLButtonElement>("#search-clear")!;
  const more = root.querySelector<HTMLButtonElement>("#search-more")!;
  const events = new AbortController();
  const options = { signal: events.signal };
  let hits: SearchHit[] = [];
  let timer: number | undefined;
  let generation = 0;
  let composing = false;
  // Results of the previous query stay visible until new ones replace them.
  let stale = false;

  const active = (id: number) =>
    id === generation && !events.signal.aborted && root.isConnected;
  const fail = (id: number) => {
    if (!active(id)) return;
    resetOnRetry = true;
    onError();
  };

  async function renderPage(id: number, advance: boolean) {
    const start = advance ? list.childElementCount : 0;
    more.disabled = true;
    list.setAttribute("aria-busy", "true");
    try {
      const items = await withDeadline(
        Promise.all(hits.slice(start, start + PAGE_SIZE).map(resultElement)),
        12000,
        "Search fragments timed out",
      );
      if (!active(id)) return;
      if (!advance) {
        list.replaceChildren();
        drawer.scrollTop = 0;
      }
      list.append(...items);
      markStale(false);
      more.hidden = list.childElementCount >= hits.length;
      summary.textContent = hits.length
        ? `검색 결과 ${hits.length}개`
        : "검색 결과가 없습니다. 다른 단어로 검색해 보세요.";
      if (advance) items[0]?.querySelector("a")?.focus();
    } catch {
      fail(id);
    } finally {
      if (active(id)) {
        list.removeAttribute("aria-busy");
        more.disabled = false;
      }
    }
  }

  async function query(term: string, id: number) {
    try {
      const result = await withDeadline(
        engine.search(term),
        12000,
        "Search timed out",
      );
      if (!active(id)) return;
      hits = result.results;
      await renderPage(id, false);
    } catch {
      fail(id);
    }
  }

  function markStale(value: boolean) {
    stale = value;
    list.toggleAttribute("data-stale", value);
  }

  function invalidateResults() {
    generation++;
    window.clearTimeout(timer);
    hits = [];
    list.removeAttribute("aria-busy");
    more.hidden = true;
    more.disabled = false;
    markStale(list.childElementCount > 0);
  }

  function resetResults() {
    invalidateResults();
    list.replaceChildren();
    markStale(false);
    summary.textContent = "";
    drawer.scrollTop = 0;
  }

  const schedule = () => {
    clear.hidden = !input.value;
    let term = input.value.trim().normalize("NFC");
    // The last Hangul syllable stays in composition until another key ends
    // it. Search once typing pauses, without a half-typed consonant.
    if (composing) term = term.replace(/[ㄱ-ㅎㅏ-ㅣ]+$/, "");
    if (!term) {
      resetResults();
      return;
    }
    invalidateResults();
    summary.textContent = "검색 중…";
    const id = generation;
    timer = window.setTimeout(
      () => void query(term, id),
      composing ? 350 : 120,
    );
  };

  input.addEventListener(
    "compositionstart",
    () => {
      composing = true;
    },
    options,
  );
  input.addEventListener(
    "compositionend",
    () => {
      composing = false;
      schedule();
    },
    options,
  );
  input.addEventListener("input", schedule, options);
  clear.addEventListener(
    "click",
    () => {
      input.value = "";
      schedule();
      input.focus();
    },
    options,
  );
  more.addEventListener(
    "click",
    () => void renderPage(generation, true),
    options,
  );
  root.addEventListener(
    "keydown",
    (event) => {
      if (
        composing ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      const links = [
        ...(input.value
          ? list
          : (root.querySelector(".search-shortcuts") ?? list)
        ).querySelectorAll("a"),
      ];
      const index = links.findIndex((link) => link === event.target);
      if (event.target !== input && index < 0) return;
      if (event.key === "Enter" && event.target === input) {
        const first = list.querySelector("a");
        if (!first || stale) return;
        event.preventDefault();
        first.click();
      } else if (
        event.key === "ArrowDown" ||
        (event.key === "ArrowUp" && index >= 0)
      ) {
        event.preventDefault();
        const next = event.key === "ArrowUp" ? index - 1 : index + 1;
        const target =
          links[next] ?? (next >= 0 && !more.hidden ? more : input);
        target.focus();
      }
    },
    options,
  );
  schedule(); // Includes text entered before the lazy import completed.
  return () => {
    events.abort();
    resetResults();
    clear.hidden = true;
  };
}

export async function ensurePagefindUi() {
  const root = document.getElementById("search");
  if (!root) return null;
  if (resetOnRetry) {
    await loadPagefindEngine.reset();
    resetOnRetry = false;
  }
  const [engine] = await Promise.all([
    loadPagefindEngine(),
    loadDynamicFonts(),
  ]);
  if (!root.isConnected || root !== document.getElementById("search"))
    return null;
  return (onError: () => void) => bindSearch(root, engine, onError);
}
