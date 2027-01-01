import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { IconType } from './Icon';
import {
  IconHome,
  IconHomeFilled,
  IconLogin2,
  IconMessageCircle,
  IconMessageCircleFilled,
  IconPhotoUp,
  IconUser,
  IconUserFilled,
} from './icons';
import NavIcon from './NavIcon';
import UnreadBadge from './UnreadBadge';

const iconClassName = 'transition-[scale] duration-150 ease-out motion-safe:group-active:scale-90';
const itemClassName =
  'group flex min-w-0 flex-col items-center justify-center gap-0.5 text-xs font-semibold ' +
  '-outline-offset-2 transition-[background-color,color] duration-150 active:bg-raised';
// Its color is too close to that of the others to tell them apart by only that. A border, because
// that also shows in forced colors. It's always there, so that it can grow and shrink.
const linkClassName =
  'before:absolute before:inset-x-5 before:top-0 before:border-t-3 before:border-accent ' +
  'before:transition-[scale,opacity] before:duration-200 before:ease-out ' +
  'not-aria-[current=page]:before:scale-x-0 not-aria-[current=page]:before:opacity-0';

type BottomNavProps = { username?: string; unread: number; onUpload: () => void };

/** The nav of phones, within reach of a thumb. Everything else is in the menu of the top bar. */
const BottomNav = ({ username, unread, onUpload }: BottomNavProps) => {
  const { pathname } = useLocation();

  const link = (name: string, to: string, icon: IconType, filled?: IconType, badge?: ReactNode) => {
    const isCurrent = pathname === to;
    return (
      <Link
        to={to}
        aria-current={isCurrent ? 'page' : undefined}
        className={`relative ${itemClassName} ${linkClassName}
          ${isCurrent ? 'text-accent' : 'text-muted'}`}
        // Gets the latest posts, like the logo
        reloadDocument={to === '/'}
      >
        <NavIcon className={iconClassName} icon={icon} filled={filled} />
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
      {link('Home', '/', IconHome, IconHomeFilled)}
      <button type="button" className={`${itemClassName} text-muted`} onClick={onUpload}>
        <NavIcon className={iconClassName} icon={IconPhotoUp} />
        Upload
      </button>
      {link(
        'Messages',
        '/messages',
        IconMessageCircle,
        IconMessageCircleFilled,
        <UnreadBadge
          count={unread}
          className="absolute top-1.25 left-1/2 ml-2.5 ring-2 ring-card"
        />
      )}
      {username
        ? link('Profile', `/user/${username}`, IconUser, IconUserFilled)
        : link('Log in', '/login', IconLogin2)}
    </nav>
  );
};

export default BottomNav;
