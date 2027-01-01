import Icon from 'components/Icon';
import { IconArrowDown } from 'components/icons';
import UnreadBadge from 'components/UnreadBadge';
import { useLayoutEffect, useRef } from 'react';

type JumpToLatestProps = {
  isVisible: boolean;
  /** How many messages came in since somebody scrolled up. */
  unseen: number;
  onClick: () => void;
};

const JumpToLatest = ({ isVisible, unseen, onClick }: JumpToLatestProps) => {
  const ref = useRef<HTMLButtonElement>(null);

  // Somebody can also scroll there themselves
  useLayoutEffect(() => {
    if (!isVisible && document.activeElement === ref.current)
      ref.current?.parentElement?.querySelector('ul')?.focus({ preventScroll: true });
  }, [isVisible]);

  return (
    <button
      ref={ref}
      type="button"
      inert={!isVisible}
      className={`absolute right-4 bottom-3 z-1 grid size-11 place-items-center rounded-full border
        bg-card shadow-md transition-[scale,translate,opacity,background-color] duration-200
        ease-out hover:bg-raised motion-safe:active:scale-95
        ${isVisible ? '' : 'opacity-0 motion-safe:translate-y-2 motion-safe:scale-90'}`}
      // Leaves the focus in the message somebody is writing, which also keeps the keyboard of a phone
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      <Icon icon={IconArrowDown} />
      <span className="sr-only">Go to the latest message</span>
      <UnreadBadge count={unseen} className="absolute -top-1.5 -right-1" />
    </button>
  );
};

export default JumpToLatest;
