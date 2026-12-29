import { useEffect, useState } from 'react';
import axiosInstance from '../utilis/Axios.jsx';

// Keep the separate unpaginated bookmark ID endpoint, independent of list pages.
export function useBookmarkIds(scope, enabled = true) {
  const [state, setState] = useState({ scope, ids: [], ready: false });
  const ids = enabled && state.scope === scope ? state.ids : [];
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    axiosInstance.get('/bookmarks/ids', { signal: controller.signal }).then(({ data }) => {
      if (!controller.signal.aborted) {
        setState({ scope, ready: true, ids: (data.bookMarkedResouces ?? []).map((item) => item.resourceId) });
      }
    }).catch((error) => {
      if (!controller.signal.aborted) console.error('Error fetching bookmarked resource IDs:', error);
    });
    return () => controller.abort();
  }, [scope, enabled]);

  const onBookmarkChange = (resourceId, isBookmarked) => {
    setState((previous) => {
      const current = previous.scope === scope ? previous.ids : [];
      return {
        scope,
        ready: true,
        ids: isBookmarked
          ? [...new Set([...current, resourceId])]
          : current.filter((id) => id !== resourceId),
      };
    });
  };
  return { ids, onBookmarkChange, ready: enabled && state.scope === scope && state.ready };
}
