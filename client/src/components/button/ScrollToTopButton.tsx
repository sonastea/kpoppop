import { faArrowUp } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useSyncExternalStore } from 'react';
import { smoothly } from 'utils/motion';

const SHOW_AFTER = 56;

const subscribe = (onScroll: () => void) => {
  document.addEventListener('scroll', onScroll, { passive: true });
  return () => document.removeEventListener('scroll', onScroll);
};

const isScrolled = () => window.scrollY >= SHOW_AFTER;

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: smoothly(),
  });
};

const ScrollToTopButton = () => {
  const visible = useSyncExternalStore(subscribe, isScrolled);

  return (
    <button
      type="button"
      aria-label="Scroll to top"
      inert={!visible}
      className={`fixed right-4 bottom-[calc(var(--bottom-nav)+1rem)] z-5 grid size-9
        place-items-center rounded-full bg-primary text-xl text-on-primary
        transition-[scale,opacity,background-color] duration-150 ease-out hover:bg-primary-hover
        motion-safe:active:scale-95 md:right-8 md:bottom-8
        ${visible ? '' : 'opacity-0 motion-safe:scale-90'}`}
      onClick={scrollToTop}
    >
      <FontAwesomeIcon icon={faArrowUp} />
    </button>
  );
};

export default ScrollToTopButton;
