import { faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { focusPage } from 'utils/focus';
import { smoothly } from 'utils/motion';

const subscribe = (onScroll: () => void) => {
  document.addEventListener('scroll', onScroll, { passive: true });
  return () => document.removeEventListener('scroll', onScroll);
};

/** Not before the top is out of sight for a while. */
const isScrolled = () => window.scrollY >= window.innerHeight * 1.5;

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: smoothly(),
  });
};

const ScrollToTopButton = () => {
  const visible = useSyncExternalStore(subscribe, isScrolled);
  const ref = useRef<HTMLButtonElement>(null);

  // However they got to the top, the keyboard would continue from the end of the page otherwise
  useLayoutEffect(() => {
    if (!visible && document.activeElement === ref.current) focusPage();
  }, [visible]);

  return (
    <button
      ref={ref}
      type="button"
      aria-label="Scroll to top"
      inert={!visible}
      className={`fixed right-4 bottom-[calc(var(--bottom-nav)+1rem)] z-5 grid size-11
        place-items-center rounded-full border bg-card text-lg
        transition-[scale,opacity,background-color] duration-150 ease-out hover:bg-raised
        motion-safe:active:scale-95 md:right-8 md:bottom-8
        ${visible ? '' : 'opacity-0 motion-safe:scale-90'}`}
      onClick={() => {
        focusPage();
        scrollToTop();
      }}
    >
      <FontAwesomeIcon icon={faArrowUp} />
    </button>
  );
};

export default ScrollToTopButton;
