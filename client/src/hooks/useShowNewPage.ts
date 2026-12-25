import { useEffect, useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { fadeIn } from 'utils/motion';

/** Browsers scroll to where the next page was while the previous one is still there. */
let isLeaving = false;
/** Phones already show the page moving in when somebody swipes to go back. */
let isAnimated = false;

// Not in the hook, because the router would be first then. It can show the next page before other
// listeners run.
window.addEventListener('popstate', (e) => {
  isLeaving = true;
  isAnimated = e.hasUAVisualTransition;
});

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

  useEffect(() => {
    const remember = () => {
      if (!isLeaving) positions.current.set(current.current.key, window.scrollY);
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, []);

  useLayoutEffect(() => {
    const isNewPage = current.current.pathname !== location.pathname;
    current.current = location;
    const shouldFade = !isAnimated;
    isLeaving = isAnimated = false;
    if (!isNewPage) return;

    const top = isGoingBack ? (positions.current.get(location.key) ?? 0) : 0;
    window.scrollTo({ top, behavior: 'instant' });
    ref.current?.focus({ preventScroll: true });
    if (ref.current && shouldFade) fadeIn(ref.current);
  }, [location]);

  return ref;
};

export default useShowNewPage;
