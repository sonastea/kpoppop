import {
  faArrowRightToBracket,
  faArrowUpFromBracket,
  faBars,
  faEnvelope,
  faHouse,
  faMessage,
  faUserPlus,
} from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { isModerator, useAuth } from 'contexts/AuthContext';
import useStartUpload from 'hooks/useStartUpload';
import useUnreadMessages from 'hooks/useUnreadMessages';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import Avatar from './Avatar';
import BottomNav from './BottomNav';
import LightsSwitch from './LightsSwitch';
import useUploadMeme from './meme/hooks/useUploadMeme';
import { iconButtonClassName, primaryClassName, railItemClassName } from './styles';
import ThemeToggle from './ThemeToggle';
import UnreadBadge from './UnreadBadge';

// Most of what this needs is for its menu, which is no use when you're logged out
const NavBarLoggedIn = lazy(() => import('./NavBarLoggedIn'));
const MobileMenu = lazy(() => import('./MobileMenu'));

const HOME = { name: 'Home', to: '/', icon: faHouse };
const MESSAGES = { name: 'Messages', to: '/messages', icon: faMessage };
const CONTACT = { name: 'Contact', to: '/contact', icon: faEnvelope };
const MODERATION = { name: 'Moderation', to: '/employees-only-do-not-enter' };
const LOGGED_OUT = [
  { name: 'Log in', to: '/login', icon: faArrowRightToBracket },
  { name: 'Register', to: '/register', icon: faUserPlus },
];

const Logo = ({ className }: { className: string }) => (
  <img
    src="/images/header_logo.png"
    alt="Kpoppop Logo"
    // Saves space for it, otherwise the links next to it move once it has loaded
    width={480}
    height={320}
    className={`${className} w-auto object-contain`}
  />
);

const NavBar = () => {
  const { user, logout } = useAuth();
  const { setShowUploadMeme } = useUploadMeme();
  const { pathname } = useLocation();
  const [params, setParams] = useSearchParams();
  // Undefined until it's opened, so that it isn't downloaded before then
  const [isMobileNavOpen, setMobileNav] = useState<boolean>();
  const username = user?.username;

  const upload = useStartUpload();
  const unread = useUnreadMessages();

  // Continues what somebody had to log in for
  const shouldUpload = !!username && params.has('upload');
  useEffect(() => {
    if (!shouldUpload) return;
    setShowUploadMeme(true);
    setParams({}, { replace: true });
  }, [shouldUpload]);

  // The rest is in the bottom nav
  const mobileNavItems = username
    ? [
        { name: 'Settings', to: '/profile/settings' },
        ...(isModerator(user) ? [MODERATION] : []),
        CONTACT,
      ]
    : [...LOGGED_OUT, CONTACT];

  const railLink = ({ name, to, icon }: typeof HOME) => (
    <Link
      key={to}
      to={to}
      title={name}
      // Gets the latest posts, like the logo
      reloadDocument={to === '/' && pathname === to}
      aria-current={pathname === to ? 'page' : undefined}
      className={`${railItemClassName}
        ${pathname === to ? 'font-extrabold text-accent' : 'font-medium'}`}
    >
      <span className="grid w-6 shrink-0 place-items-center text-xl">
        <FontAwesomeIcon icon={icon} />
      </span>
      <span className="max-xl:sr-only">{name}</span>
      {/* On the corner of the icon, so that nothing moves when it shows up */}
      {to === MESSAGES.to && <UnreadBadge count={unread} className="absolute top-0.5 left-7" />}
    </Link>
  );

  return (
    <>
      <nav
        aria-label="Site"
        className="site-nav fixed inset-x-0 top-0 z-10 border-b border-line bg-card
          px-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] md:hidden"
      >
        <div className="flex h-nav-mobile items-center gap-1 px-3 sm:h-nav-larger">
          <Link
            aria-label="Home"
            className="mr-auto flex shrink-0 items-center"
            reloadDocument
            to="/"
          >
            <Logo className="h-10 sm:h-12" />
          </Link>
          <ThemeToggle />
          <button
            type="button"
            aria-label="Menu"
            aria-haspopup="dialog"
            aria-expanded={!!isMobileNavOpen}
            className={`${iconButtonClassName} text-xl`}
            onClick={() => setMobileNav(true)}
          >
            <FontAwesomeIcon icon={faBars} />
          </button>
        </div>
      </nav>

      {/* As wide as the page, so that the nav stays next to it on very wide screens */}
      <div className="pointer-events-none fixed inset-0 z-10 max-md:hidden">
        <div className="mx-auto h-full max-w-(--shell)">
          <nav
            aria-label="Site"
            className="rail pointer-events-auto flex h-full w-(--rail) flex-col items-center gap-1
              overflow-y-auto px-3 py-4 xl:items-stretch"
          >
            <Link
              aria-label="Home"
              className="mb-3 flex shrink-0 items-center xl:px-2"
              reloadDocument
              to="/"
            >
              <Logo className="h-9 xl:h-14" />
            </Link>
            {[HOME, MESSAGES, CONTACT, ...(username ? [] : LOGGED_OUT)].map(railLink)}
            {username && (
              <Suspense
                fallback={
                  <span className={`${railItemClassName} font-medium`}>
                    <Avatar
                      photo={user.photo}
                      username={username}
                      alt=""
                      className="size-7 rounded-full bg-tint object-cover xl:-mx-0.5"
                    />
                    <span className="max-xl:sr-only">{username}</span>
                  </span>
                }
              >
                <NavBarLoggedIn
                  isModerator={isModerator(user)}
                  username={username}
                  photo={user.photo}
                  logout={logout}
                />
              </Suspense>
            )}
            <button
              type="button"
              title="Upload"
              className={`${primaryClassName} mt-3 shrink-0 max-xl:size-12 max-xl:p-0 xl:py-3
                xl:text-lg`}
              onClick={upload}
            >
              <FontAwesomeIcon className="text-lg xl:mr-2" icon={faArrowUpFromBracket} />
              <span className="max-xl:sr-only">Upload</span>
            </button>
            <div className="mt-2 roomy:hidden">
              <ThemeToggle />
            </div>
            <LightsSwitch className="mt-6 hidden roomy:flex" />
          </nav>
        </div>
      </div>

      <Suspense>
        {isMobileNavOpen !== undefined && (
          <MobileMenu
            open={isMobileNavOpen}
            onClose={() => setMobileNav(false)}
            items={mobileNavItems}
            logout={username ? logout : undefined}
          />
        )}
      </Suspense>
      <BottomNav username={username} unread={unread} onUpload={upload} />
    </>
  );
};

export default NavBar;
