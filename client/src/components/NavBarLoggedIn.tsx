import {
  faAngleDown,
  faAnglesDown,
  faArrowRightFromBracket,
  faGears,
  faMessage,
  faUser,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Link, useLocation } from 'react-router';

const itemClassName = 'flex w-full items-center px-4 py-2 text-sm data-focus:bg-once-200';

const NavBarLoggedIn = ({ username, logout }: { username: string; logout: () => void }) => {
  const { pathname } = useLocation();
  const links = [
    { name: 'Profile', to: `/user/${username}`, icon: faUser },
    { name: 'Messages', to: '/messages', icon: faMessage },
    { name: 'Settings', to: '/profile/settings', icon: faGears },
  ];

  return (
    <Menu as="div" className="relative hidden md:block">
      {({ open }) => (
        <>
          <MenuButton
            className="inline-flex h-full items-center p-2 font-semibold text-once-900
              hover:bg-once-200"
          >
            {username}
            <FontAwesomeIcon
              className="ml-2 text-slate-700"
              icon={open ? faAnglesDown : faAngleDown}
            />
          </MenuButton>
          <MenuItems
            transition
            className="absolute right-0 z-50 m-2 w-40 overflow-hidden rounded-md border bg-white
              shadow-md transition duration-100 ease-out focus:outline-hidden data-closed:scale-95
              data-closed:opacity-0"
          >
            {links.map(({ name, to, icon }) => (
              <MenuItem key={to}>
                <Link
                  className={`${itemClassName}
                  ${pathname === to ? 'border-r-2 border-r-once' : 'border-none'}`}
                  to={to}
                >
                  <FontAwesomeIcon viewBox="0 0 512 512" className="mr-3" icon={icon} />
                  {name}
                </Link>
              </MenuItem>
            ))}
            <MenuItem>
              <button className={`${itemClassName} border-t`} onClick={logout}>
                <FontAwesomeIcon
                  viewBox="0 0 512 512"
                  className="mr-3"
                  icon={faArrowRightFromBracket}
                />
                Logout
              </button>
            </MenuItem>
          </MenuItems>
        </>
      )}
    </Menu>
  );
};

export default NavBarLoggedIn;
