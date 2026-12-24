import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';

/**
 * Does what browsers do when they load a page, for the ones that the nav opens without loading
 * one: start at the top, or where it was left when going back, and focus it.
 *
 * `ScrollRestoration` of the router isn't used because it also takes over from the browser when a
 * page does load, which is how posts open.
 */
const useShowNewPage = () => {
  const ref = useRef<HTMLElement>(null);
  const location = useLocation();
  const isGoingBack = useNavigationType() === 'POP';
  const current = useRef(location);
  const positions = useRef(new Map<string, number>());
  const isLeaving = useRef(false);

  useEffect(() => {
    const remember = () => {
      if (!isLeaving.current) positions.current.set(current.current.key, window.scrollY);
    };
    // Browsers scroll to where the next page was while the previous one is still there
    const leave = () => {
      isLeaving.current = true;
    };
    window.addEventListener('scroll', remember, { passive: true });
    window.addEventListener('popstate', leave);
    return () => {
      window.removeEventListener('scroll', remember);
      window.removeEventListener('popstate', leave);
    };
  }, []);

  useLayoutEffect(() => {
    const isNewPage = current.current.pathname !== location.pathname;
    current.current = location;
    isLeaving.current = false;
    if (!isNewPage) return;

    const top = isGoingBack ? (positions.current.get(location.key) ?? 0) : 0;
    window.scrollTo({ top, behavior: 'instant' });
    ref.current?.focus({ preventScroll: true });
  }, [location]);

  return ref;
};

export default useShowNewPage;
