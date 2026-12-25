import {
  faArrowUpFromBracket,
  faHouse,
  faMessage,
  faUser,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import UnreadBadge from './UnreadBadge';

const iconClassName =
  'text-xl transition-[scale] duration-150 ease-out motion-safe:group-active:scale-90';
const itemClassName =
  'group flex min-w-0 flex-col items-center justify-center gap-1 text-xs font-semibold ' +
  '-outline-offset-2 transition-[background-color,color] duration-150 active:bg-raised';

type BottomNavProps = { username?: string; unread: number; onUpload: () => void };

/** The nav of phones, within reach of a thumb. Everything else is in the menu of the top bar. */
const BottomNav = ({ username, unread, onUpload }: BottomNavProps) => {
  const { pathname } = useLocation();

  const link = (name: string, to: string, icon: typeof faHouse, badge?: ReactNode) => {
    const isCurrent = pathname === to;
    return (
      <Link
        to={to}
        aria-current={isCurrent ? 'page' : undefined}
        className={`relative ${itemClassName} ${isCurrent ? 'text-accent' : 'text-muted'}`}
        // Gets the latest posts, like the logo
        reloadDocument={to === '/'}
      >
        <FontAwesomeIcon className={iconClassName} icon={icon} />
        {name}
        {badge}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Main"
      className="bottom-nav fixed inset-x-0 bottom-0 z-9 grid h-(--bottom-nav) grid-cols-4 border-t
        bg-card px-[env(safe-area-inset-left)] pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {link('Home', '/', faHouse)}
      <button type="button" className={`${itemClassName} text-muted`} onClick={onUpload}>
        <FontAwesomeIcon className={iconClassName} icon={faArrowUpFromBracket} />
        Upload
      </button>
      {link(
        'Messages',
        '/messages',
        faMessage,
        <UnreadBadge count={unread} className="absolute top-1 left-1/2 ml-1" />
      )}
      {username ? link('Profile', `/user/${username}`, faUser) : link('Log in', '/login', faUser)}
    </nav>
  );
};

export default BottomNav;
