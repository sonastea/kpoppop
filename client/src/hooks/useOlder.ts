import { useRef, useState } from 'react';

/**
 * Loads what comes after the first page of a list that goes from new to old, for whoever gets to the
 * end of it.
 */
const useOlder = <T extends { id: number }>({
  first,
  total,
  fetchBefore,
  onLoaded,
}: {
  first: T[];
  /** How many there are, including the ones on the first page. */
  total: number;
  /** Requests the ones before this id, and rejects when that doesn't work. */
  fetchBefore: (id: number) => Promise<T[]>;
  onLoaded: (items: T[]) => void;
}) => {
  const [hasMore, setHasMore] = useState(first.length > 0 && first.length < total);
  const [status, setStatus] = useState<'loading' | 'failed'>();
  // Not from what is on the screen, where some can be gone by now
  const loaded = useRef({ count: first.length, last: first[first.length - 1]?.id });
  const isLoading = useRef(false);

  const loadMore = async () => {
    if (isLoading.current || !hasMore) return;
    isLoading.current = true;
    setStatus('loading');
    try {
      const items = await fetchBefore(loaded.current.last);
      const count = loaded.current.count + items.length;
      // There can be fewer than there were, but every page before the last one is as long
      if (items.length < first.length || count >= total) setHasMore(false);
      if (items.length > 0) {
        loaded.current = { count, last: items[items.length - 1].id };
        onLoaded(items);
      }
      setStatus(undefined);
    } catch {
      setStatus('failed');
    }
    isLoading.current = false;
  };

  return { hasMore, status, loadMore };
};

export default useOlder;
