import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Dialog, DialogBackdrop, DialogPanel, Transition } from '@headlessui/react';
import useMediaQuery from 'hooks/useMediaQuery';
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { iconButtonClassName } from './styles';

const itemClassName =
  'rounded-full px-4 py-2.5 text-left font-semibold transition-colors duration-150 active:bg-line';

type MobileMenuProps = {
  open: boolean;
  onClose: () => void;
  items: { name: string; to: string }[];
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
    <Transition appear show={open && !isWide}>
      <Dialog onClose={onClose} aria-label="Menu" className="relative z-100">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/50 transition-opacity duration-200 ease-out
            data-closed:opacity-0"
        />
        <DialogPanel
          transition
          className="fixed inset-y-0 right-0 flex w-3/4 max-w-xs flex-col gap-4 overflow-auto
            rounded-l-2xl bg-card p-5 pr-[max(1.25rem,env(safe-area-inset-right))]
            pb-[max(1.25rem,env(safe-area-inset-bottom))] transition-[translate,opacity]
            duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-leave:duration-200
            motion-safe:data-closed:translate-x-full motion-reduce:data-closed:opacity-0"
        >
          <button
            type="button"
            className={`${iconButtonClassName} -mt-2 -mr-1 ml-auto text-xl`}
            aria-label="Close menu"
            onClick={onClose}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
          <nav aria-label="More" className="flex flex-col gap-1">
            {items.map(({ name, to }) => (
              <Link
                key={to}
                to={to}
                aria-current={pathname === to ? 'page' : undefined}
                className={`${itemClassName}
                ${pathname === to ? 'bg-tint text-accent' : 'hover:bg-raised'}`}
                onClick={onClose}
              >
                {name}
              </Link>
            ))}
            {logout && (
              <button type="button" className={`${itemClassName} hover:bg-raised`} onClick={logout}>
                Log out
              </button>
            )}
          </nav>
        </DialogPanel>
      </Dialog>
    </Transition>
  );
};

export default MobileMenu;
