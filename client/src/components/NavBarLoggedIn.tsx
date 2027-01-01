import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { Link, useLocation } from 'react-router';
import Avatar from './Avatar';
import Icon from './Icon';
import { IconChevronDown, IconGavel, IconLogout, IconSettings, IconUser } from './icons';
import { menuItemClassName, railIconClassName, railItemClassName } from './styles';

const itemClassName =
  `${menuItemClassName} w-full gap-2.5 py-2 text-sm font-medium ` +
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
    { name: 'Profile', to: `/user/${username}`, icon: IconUser },
    { name: 'Settings', to: '/profile/settings', icon: IconSettings },
    ...(isModerator
      ? [{ name: 'Moderation', to: '/employees-only-do-not-enter', icon: IconGavel }]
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
          // The ring is what shows that the menu is open when there is no space for the arrow
          className={`size-7 shrink-0 rounded-full bg-tint object-cover outline-2 outline-offset-2
            outline-transparent group-data-open:outline-accent xl:-mx-0.5 ${railIconClassName}`}
        />
        <span className="truncate max-xl:sr-only">{username}</span>
        <Icon
          className="-ml-1.5 text-sm text-muted transition-[rotate] duration-200 ease-out
            group-data-open:rotate-180 motion-reduce:transition-none max-xl:hidden"
          icon={IconChevronDown}
        />
      </MenuButton>
      <MenuItems
        transition
        // Menus don't have to keep the page from scrolling
        modal={false}
        // Not inside of the nav, which scrolls when the screen isn't high enough
        anchor={{ to: 'bottom start', gap: 4 }}
        className="z-50 w-48 origin-top-left rounded-photocard border bg-card p-1 shadow-lg
          shadow-black/15 transition-[opacity,scale,translate] duration-200 ease-out
          focus:outline-hidden data-closed:opacity-0 data-leave:duration-150
          motion-safe:data-closed:-translate-y-2 motion-safe:data-closed:scale-95
          xl:w-[calc(var(--rail)-1.5625rem)]"
      >
        {links.map(({ name, to, icon }) => (
          <MenuItem key={to}>
            <Link
              className={`${itemClassName} ${pathname === to ? 'bg-tint text-accent' : ''}`}
              to={to}
            >
              <Icon className="mx-px text-base" icon={icon} />
              {name}
            </Link>
          </MenuItem>
        ))}
        <MenuItem>
          <button className={itemClassName} onClick={logout}>
            <Icon className="mx-px text-base" icon={IconLogout} />
            Log out
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
};

export default NavBarLoggedIn;
