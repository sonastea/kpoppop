import { faArrowDown } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import UnreadBadge from 'components/UnreadBadge';

type JumpToLatestProps = {
  isVisible: boolean;
  /** How many messages came in since somebody scrolled up. */
  unseen: number;
  onClick: () => void;
};

const JumpToLatest = ({ isVisible, unseen, onClick }: JumpToLatestProps) => (
  <button
    type="button"
    inert={!isVisible}
    className={`absolute right-4 bottom-3 z-1 grid size-11 place-items-center rounded-full border
      bg-card shadow-md transition-[scale,translate,opacity,background-color] duration-200 ease-out
      hover:bg-raised motion-safe:active:scale-95
      ${isVisible ? '' : 'opacity-0 motion-safe:translate-y-2 motion-safe:scale-90'}`}
    // Leaves the focus in the message somebody is writing, which also keeps the keyboard of a phone
    onMouseDown={(e) => e.preventDefault()}
    onClick={onClick}
  >
    <FontAwesomeIcon icon={faArrowDown} />
    <span className="sr-only">Go to the latest message</span>
    <UnreadBadge count={unseen} className="absolute -top-1.5 -right-1" />
  </button>
);

export default JumpToLatest;
