import {
  faAngleDown,
  faArrowRightFromBracket,
  faGavel,
  faGears,
  faMessage,
  faUser,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Link, useLocation } from 'react-router';
import Avatar from './Avatar';
import { railItemClassName } from './styles';

const itemClassName =
  'flex min-h-10 w-full items-center rounded-photocard px-3 py-2 text-sm font-medium ' +
  '-outline-offset-2 outline-accent data-focus:bg-raised data-focus:outline-2';

type NavBarLoggedInProps = {
  username: string;
  photo?: string;
  isModerator: boolean;
  logout: () => void;
};

const NavBarLoggedIn = ({ username, photo, isModerator, logout }: NavBarLoggedInProps) => {
  const { pathname } = useLocation();
  const links = [
    { name: 'Profile', to: `/user/${username}`, icon: faUser },
    { name: 'Messages', to: '/messages', icon: faMessage },
    { name: 'Settings', to: '/profile/settings', icon: faGears },
    ...(isModerator
      ? [{ name: 'Moderation', to: '/employees-only-do-not-enter', icon: faGavel }]
      : []),
  ];

  return (
    <Menu as="div" className="max-xl:w-12">
      <MenuButton
        title={username}
        className={`${railItemClassName} max-w-full font-medium data-open:bg-raised`}
      >
        <Avatar
          photo={photo}
          username={username}
          alt=""
          className="size-7 shrink-0 rounded-full bg-tint object-cover xl:-mx-0.5"
        />
        <span className="truncate max-xl:sr-only">{username}</span>
        <FontAwesomeIcon className="-ml-1.5 text-sm text-muted max-xl:hidden" icon={faAngleDown} />
      </MenuButton>
      <MenuItems
        transition
        // Menus don't have to keep the page from scrolling
        modal={false}
        // Not inside of the nav, which scrolls when the screen isn't high enough
        anchor={{ to: 'bottom start', gap: 4 }}
        className="z-50 w-48 origin-top-left rounded-photocard border bg-card p-1 shadow-lg
          shadow-black/15 transition duration-100 ease-out focus:outline-hidden data-closed:scale-95
          data-closed:opacity-0"
      >
        {links.map(({ name, to, icon }) => (
          <MenuItem key={to}>
            <Link
              className={`${itemClassName} ${pathname === to ? 'bg-tint text-accent' : ''}`}
              to={to}
            >
              <FontAwesomeIcon viewBox="0 0 512 512" className="mr-3" icon={icon} />
              {name}
            </Link>
          </MenuItem>
        ))}
        <MenuItem>
          <button className={itemClassName} onClick={logout}>
            <FontAwesomeIcon
              viewBox="0 0 512 512"
              className="mr-3"
              icon={faArrowRightFromBracket}
            />
            Log out
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
};

export default NavBarLoggedIn;
