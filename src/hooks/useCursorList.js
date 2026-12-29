import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCursorList } from '../utilis/cursorList.js';
import { fetchCursorPage } from '../api/cursorListsApi.js';

// Scope changes invalidate the controller, never reusing another account's list.
export function useCursorList(list, scope = '') {
  const controller = useMemo(() => {
    // Scope is part of the controller's identity, not a client-supplied owner filter.
    return createCursorList({ scope, fetchPage: (criteria) => fetchCursorPage(list, criteria) });
  }, [list, scope]);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => {
    controller.start();
    return () => controller.stop();
  }, [controller]);

  return { ...state, ...controller };
}
