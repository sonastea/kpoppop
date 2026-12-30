import { useCallback, useEffect, useRef } from 'react';

/** Like `setTimeout`, but not for who went to another page. Also when it starts after that. */
const useDelay = () => {
  const isMounted = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  return useCallback((callback: () => void, ms: number) => {
    if (isMounted.current) timers.current.push(setTimeout(callback, ms));
  }, []);
};

export default useDelay;
