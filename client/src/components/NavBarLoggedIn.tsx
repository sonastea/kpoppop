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

const itemClassName =
  'flex min-h-10 w-full items-center rounded-lg px-3 py-2 text-sm font-medium ' +
  '-outline-offset-2 outline-accent data-focus:bg-raised data-focus:outline-2';

type NavBarLoggedInProps = { username: string; isModerator: boolean; logout: () => void };

const NavBarLoggedIn = ({ username, isModerator, logout }: NavBarLoggedInProps) => {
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
    <Menu as="div" className="relative hidden md:block">
      {({ open }) => (
        <>
          <MenuButton
            className="inline-flex items-center rounded-full px-4 py-2 font-semibold
              transition-colors duration-150 hover:bg-raised"
          >
            {username}
            <FontAwesomeIcon
              className={`ml-2 text-sm text-muted transition-[rotate] duration-150
              ${open ? 'rotate-180' : ''}`}
              icon={faAngleDown}
            />
          </MenuButton>
          <MenuItems
            transition
            // Menus don't have to keep the page from scrolling
            modal={false}
            className="absolute right-0 z-50 mt-2 w-44 origin-top-right rounded-xl border bg-card
              p-1 shadow-lg shadow-black/15 transition duration-100 ease-out focus:outline-hidden
              data-closed:scale-95 data-closed:opacity-0"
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
        </>
      )}
    </Menu>
  );
};

export default NavBarLoggedIn;
