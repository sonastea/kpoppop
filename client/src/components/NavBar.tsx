import { faArrowUpFromBracket, faBars } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { isModerator, useAuth } from 'contexts/AuthContext';
import useStartUpload from 'hooks/useStartUpload';
import useUnreadMessages from 'hooks/useUnreadMessages';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import BottomNav from './BottomNav';
import useUploadMeme from './meme/hooks/useUploadMeme';
import { iconButtonClassName, primaryClassName } from './styles';
import ThemeToggle from './ThemeToggle';
import UnreadBadge from './UnreadBadge';

// Most of what this needs is for its menu, which is no use when you're logged out
const NavBarLoggedIn = lazy(() => import('./NavBarLoggedIn'));
const MobileMenu = lazy(() => import('./MobileMenu'));

const HOME = { name: 'Home', to: '/' };
const MESSAGES = { name: 'Messages', to: '/messages' };
const CONTACT = { name: 'Contact', to: '/contact' };
const MODERATION = { name: 'Moderation', to: '/employees-only-do-not-enter' };
const LOGGED_OUT = [
  { name: 'Log in', to: '/login' },
  { name: 'Register', to: '/register' },
];

const linkClassName =
  'relative rounded-full px-4 py-2 font-semibold transition-colors duration-150';
const currentClassName = 'bg-tint text-accent';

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

  const desktopLink = ({ name, to }: typeof HOME) => (
    <Link
      key={to}
      to={to}
      // Gets the latest posts, like the logo
      reloadDocument={to === '/' && pathname === to}
      aria-current={pathname === to ? 'page' : undefined}
      className={`${linkClassName} ${pathname === to ? currentClassName : 'hover:bg-raised'}`}
    >
      {name}
      {/* In the corner, so that the other links don't move when it shows up */}
      {to === MESSAGES.to && <UnreadBadge count={unread} className="absolute -top-1 right-0" />}
    </Link>
  );

  return (
    <>
      <nav
        aria-label="Site"
        className="site-nav fixed inset-x-0 top-0 z-10 border-b border-line bg-card
          px-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)]"
      >
        <div
          className="mx-auto flex h-nav-mobile items-center gap-1 px-3 sm:h-nav-larger
            md:max-w-(--breakpoint-2xl) md:px-4"
        >
          <Link aria-label="Home" className="mr-3 flex shrink-0 items-center" reloadDocument to="/">
            <Logo className="h-10 sm:h-12" />
          </Link>

          <div className="hidden items-center gap-1 md:flex">
            {desktopLink(HOME)}
            {desktopLink(MESSAGES)}
            {desktopLink(CONTACT)}
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-1">
            <button
              type="button"
              className={`${primaryClassName} mr-1 shrink-0 max-md:hidden`}
              onClick={upload}
            >
              <FontAwesomeIcon className="mr-2" icon={faArrowUpFromBracket} />
              Upload
            </button>
            <ThemeToggle />
            {username ? (
              <Suspense
                fallback={
                  <span className="hidden items-center px-4 font-semibold md:flex">{username}</span>
                }
              >
                <NavBarLoggedIn
                  isModerator={isModerator(user)}
                  username={username}
                  logout={logout}
                />
              </Suspense>
            ) : (
              <div className="hidden items-center gap-1 md:flex">{LOGGED_OUT.map(desktopLink)}</div>
            )}
            <button
              type="button"
              aria-label="Menu"
              aria-haspopup="dialog"
              aria-expanded={!!isMobileNavOpen}
              className={`${iconButtonClassName} text-xl md:hidden`}
              onClick={() => setMobileNav(true)}
            >
              <FontAwesomeIcon icon={faBars} />
            </button>
          </div>
        </div>
      </nav>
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
