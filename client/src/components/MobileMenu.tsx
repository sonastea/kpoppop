import { faArrowRightFromBracket, type IconDefinition } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import useMediaQuery from 'hooks/useMediaQuery';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import Modal from './Modal';

const itemClassName =
  'flex min-h-12 items-center gap-3 rounded-photocard px-3 text-left font-semibold ' +
  'transition-colors duration-150 active:bg-line';

type MobileMenuProps = {
  open: boolean;
  onClose: () => void;
  items: { name: string; to: string; icon: IconDefinition }[];
  /** Left out when logged out. */
  logout?: () => void;
};

/** What doesn't fit in the nav at the bottom of phones. */
const MobileMenu = ({ open, onClose, items, logout }: MobileMenuProps) => {
  const { pathname } = useLocation();
  // Turning a tablet can make the button that opened it go away
  const isWide = useMediaQuery('(min-width: 48rem)');
  useEffect(() => {
    if (isWide) onClose();
  }, [isWide]);

  return (
    <Modal sheet open={open && !isWide} onClose={onClose} title="Menu">
      <nav aria-label="More" className="-mx-3 flex flex-col">
        {items.map(({ name, to, icon }) => (
          <Link
            key={to}
            to={to}
            aria-current={pathname === to ? 'page' : undefined}
            className={`${itemClassName}
            ${pathname === to ? 'bg-tint text-accent' : 'hover:bg-raised'}`}
            onClick={onClose}
          >
            <FontAwesomeIcon icon={icon} />
            {name}
          </Link>
        ))}
        {logout && (
          <button type="button" className={`${itemClassName} hover:bg-raised`} onClick={logout}>
            <FontAwesomeIcon icon={faArrowRightFromBracket} />
            Log out
          </button>
        )}
      </nav>
    </Modal>
  );
};

export default MobileMenu;
