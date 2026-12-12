import { createRetryableLoader } from "./client/retryable-loader";

type PagefindEngine = {
  filters: () => Promise<unknown>;
  destroy: () => Promise<void>;
};

export async function withDeadline<T>(
  operation: Promise<T>,
  timeoutMs: number,
  message: string,
) {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer!);
  }
}

export function createPagefindEngineLoader<T extends PagefindEngine>(
  importEngine: () => Promise<T>,
  timeoutMs = 15000,
  resetTimeoutMs = 1000,
) {
  const loadModule = createRetryableLoader(importEngine, timeoutMs);
  let pending: Promise<T> | undefined;
  let resetFailed = false;
  let pendingReset: Promise<void> | undefined;

  async function resetEngine(engine: T) {
    try {
      await withDeadline(
        engine.destroy(),
        resetTimeoutMs,
        "Search reset timed out",
      );
    } catch (error) {
      resetFailed = true;
      throw error;
    }
  }

  async function initialize() {
    const engine = await loadModule();
    try {
      // Unlike init(), filters() waits for the metadata and WASM backend.
      await withDeadline(
        engine.filters(),
        timeoutMs,
        "Search initialization timed out",
      );
    } catch (error) {
      try {
        await resetEngine(engine);
      } catch {
        // An uncertain late reset could destroy a newer attempt. Offer the
        // existing explicit page-refresh action instead of racing that reset.
        resetFailed = true;
      }
      throw error;
    }
    return engine;
  }

  async function afterReset() {
    await pendingReset;
    return load();
  }

  const load = (): Promise<T> => {
    if (resetFailed) {
      return Promise.reject(
        new Error("Search engine reset failed; reload the page"),
      );
    }
    if (pendingReset) return afterReset();
    if (pending) return pending;
    pending = initialize().finally(() => {
      pending = undefined;
    });
    return pending;
  };

  // Pagefind can cache failed fragment downloads. Reset before a retry and
  // serialize with pending initialization to avoid invalidating a newer query.
  const reset = () => {
    if (pendingReset) return pendingReset;
    const readiness = pending;
    pendingReset = (async () => {
      await readiness?.catch(() => {});
      if (resetFailed)
        throw new Error("Search engine reset failed; reload the page");
      await resetEngine(await loadModule());
    })().finally(() => {
      pendingReset = undefined;
    });
    return pendingReset;
  };

  return Object.assign(load, { reset });
}

const bundleUrl = `${import.meta.env.BASE_URL}pagefind/pagefind.js`;

export type SearchHit = {
  data: () => Promise<{
    url: string;
    excerpt: string;
    meta: { title?: string };
  }>;
};

type SearchEngine = PagefindEngine & {
  search: (term: string) => Promise<{ results: SearchHit[] }>;
};

export const loadPagefindEngine = createPagefindEngineLoader<SearchEngine>(
  () => import(/* @vite-ignore */ bundleUrl),
);
