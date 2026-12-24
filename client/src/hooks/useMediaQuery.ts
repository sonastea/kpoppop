import { useCallback, useSyncExternalStore } from 'react';

/** For what shouldn't load when it doesn't fit. Use CSS for anything else. */
const useMediaQuery = (query: string) => {
  const subscribe = useCallback(
    (callback: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', callback);
      return () => list.removeEventListener('change', callback);
    },
    [query]
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
};

export default useMediaQuery;
