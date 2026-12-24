import { faCircleArrowUp } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useEffect, useState } from 'react';

const scrollToTop = () => {
  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
};

const ScrollToTopButton = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(document.documentElement.scrollTop >= 56);
    };
    onScroll();
    document.addEventListener('scroll', onScroll);
    return () => document.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      aria-label="Scroll to top"
      className="group fixed right-4 bottom-[calc(var(--bottom-nav)+1rem)] z-5 rounded-full text-4xl
        md:right-8 md:bottom-8"
      onClick={scrollToTop}
    >
      <FontAwesomeIcon
        icon={faCircleArrowUp}
        className="rounded-full bg-on-primary text-primary group-hover:text-primary-hover"
      />
    </button>
  );
};

export default ScrollToTopButton;
