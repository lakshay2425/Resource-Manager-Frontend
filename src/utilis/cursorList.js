// The controller is UI-independent so timers, cancellation and race handling
// can be tested without a browser. Each mounted list owns its own instance.
export const SEARCH_DEBOUNCE_MS = 500;
export const LOAD_MORE_THROTTLE_MS = 1000;

export function buildListParams({ search = '', status = '', tags = [], cursor }) {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (status) params.set('status', status);
  for (const tag of tags) params.append('tags', tag);
  if (cursor) params.set('cursor', cursor);
  return params;
}

export function normalizeListPage(data, field) {
  if (!Array.isArray(data?.[field]) || typeof data.hasMore !== 'boolean' ||
      (data.hasMore ? typeof data.nextCursor !== 'string' || !data.nextCursor : data.nextCursor !== null)) {
    throw new Error('Unexpected list response.');
  }
  return {
    items: data[field],
    hasMore: data.hasMore,
    nextCursor: data.nextCursor,
    availableTags: Array.isArray(data.availableTags) ? data.availableTags : undefined,
  };
}

export function listErrorMessage(error) {
  if (error?.response?.status === 429) {
    const retryAfter = Number(error.response.headers?.['retry-after']);
    return Number.isFinite(retryAfter) && retryAfter > 0
      ? `Too many requests. Please try again in ${Math.ceil(retryAfter)} seconds.`
      : 'Too many requests. Please wait a little and try again.';
  }
  if (error?.response?.status === 400 && error.response.data?.message) {
    return error.response.data.message;
  }
  return 'Could not load the results. Check your connection or try again.';
}

export function createCursorList({
  fetchPage,
  getId = (item) => item._id ?? item.id,
  now = () => Date.now(),
  schedule = (fn, delay) => setTimeout(fn, delay),
  clearScheduled = (id) => clearTimeout(id),
}) {
  let state = {
    search: '', status: '', tags: [], availableTags: [],
    items: [], nextCursor: null, hasMore: false,
    loading: true, loadingMore: false, throttled: false,
    error: null, moreError: null,
  };
  const listeners = new Set();
  let activeRequest = null;
  let searchTimer = null;
  let throttleTimer = null;
  let lastMore = -Infinity;
  let active = false;

  function publish(patch) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }

  function cancel() {
    if (searchTimer !== null) clearScheduled(searchTimer);
    searchTimer = null;
    if (activeRequest) activeRequest.abort();
    activeRequest = null;
    if (throttleTimer !== null) clearScheduled(throttleTimer);
    throttleTimer = null;
    lastMore = -Infinity;
  }

  function deduplicate(items) {
    const seen = new Set();
    return items.filter((item) => {
      const id = getId(item);
      if (id == null || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  async function requestPage(append) {
    if (!active || activeRequest) return;
    const controller = new AbortController();
    activeRequest = controller;
    const cursor = append ? state.nextCursor : null;
    const { search, status, tags } = state;
    publish(append ? { loadingMore: true, moreError: null } : { loading: true, error: null });

    try {
      const page = await fetchPage({ search, status, tags, cursor, signal: controller.signal });
      if (!active || activeRequest !== controller || controller.signal.aborted) return;
      // A malformed/stuck cursor cannot append indefinitely.
      if (append && page.hasMore && page.nextCursor === cursor) {
        throw new Error('Pagination cursor did not advance.');
      }
      const items = deduplicate(append ? [...state.items, ...page.items] : page.items);
      const update = {
        items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        loading: false,
        loadingMore: false,
        error: null,
        moreError: null,
      };
      if (!append && page.availableTags !== undefined) {
        update.availableTags = [...new Set(page.availableTags.filter((tag) => typeof tag === 'string'))]
          .sort((a, b) => a.localeCompare(b));
      }
      publish(update);
    } catch (error) {
      // Identity check also protects against adapters that ignore abort signals.
      if (!active || activeRequest !== controller || controller.signal.aborted) return;
      publish(append
        ? { loadingMore: false, moreError: listErrorMessage(error) }
        : { loading: false, error: listErrorMessage(error) });
    } finally {
      if (activeRequest === controller) activeRequest = null;
    }
  }

  function reset(patch = {}, debounce = false) {
    cancel();
    publish({
      ...patch,
      items: [], nextCursor: null, hasMore: false,
      loading: true, loadingMore: false, throttled: false,
      error: null, moreError: null,
    });
    if (!active) return;
    if (debounce) {
      searchTimer = schedule(() => {
        searchTimer = null;
        void requestPage(false);
      }, SEARCH_DEBOUNCE_MS);
    } else {
      void requestPage(false);
    }
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => state,
    start() {
      active = true;
      reset();
    },
    stop() {
      active = false;
      cancel();
    },
    setSearch(search) {
      if (search.trim() === state.search.trim()) {
        publish({ search });
        return;
      }
      reset({ search }, true);
    },
    setStatus(status) {
      if (status !== state.status) reset({ status });
    },
    toggleTag(tag) {
      const tags = state.tags.includes(tag) ? state.tags.filter((item) => item !== tag) : [...state.tags, tag];
      reset({ tags });
    },
    clearFilters() {
      if (state.search || state.status || state.tags.length) reset({ search: '', status: '', tags: [] });
    },
    refresh() {
      reset();
    },
    retry() {
      if (!state.loading && state.error) reset();
    },
    loadMore() {
      if (!active || activeRequest || state.loading || state.loadingMore || !state.hasMore || !state.nextCursor) return;
      if (now() - lastMore < LOAD_MORE_THROTTLE_MS) return;
      lastMore = now();
      publish({ throttled: true });
      throttleTimer = schedule(() => {
        throttleTimer = null;
        if (active) publish({ throttled: false });
      }, LOAD_MORE_THROTTLE_MS);
      return requestPage(true);
    },
  };
}
