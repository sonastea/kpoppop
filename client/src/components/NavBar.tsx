import { faArrowUpFromBracket, faBars, faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { isModerator, useAuth } from 'contexts/AuthContext';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import BottomNav from './BottomNav';
import useUploadMeme from './meme/hooks/useUploadMeme';
import { primaryClassName } from './styles';
import ThemeToggle from './ThemeToggle';

// Most of what this needs is for its menu, which is no use when you're logged out
const NavBarLoggedIn = lazy(() => import('./NavBarLoggedIn'));

const HOME = { name: 'Home', to: '/' };
const MESSAGES = { name: 'Messages', to: '/messages' };
const CONTACT = { name: 'Contact', to: '/contact' };
const MODERATION = { name: 'Moderation', to: '/employees-only-do-not-enter' };
const LOGGED_OUT = [
  { name: 'Login', to: '/login' },
  { name: 'Register', to: '/register' },
];

const linkClassName = 'rounded-full px-4 py-2 font-semibold transition-colors duration-150';
const currentClassName = 'bg-tint text-accent';

const Logo = ({ className }: { className: string }) => (
  <img src="/images/header_logo.png" alt="Kpoppop Logo" className={`${className} object-contain`} />
);

const NavBar = () => {
  const { user, logout } = useAuth();
  const { setShowUploadMeme } = useUploadMeme();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [isMobileNavOpen, setMobileNav] = useState(false);
  const username = user?.username;

  const toggleMobileNav = () => setMobileNav((open) => !open);
  const closeMobileNav = () => setMobileNav(false);

  const upload = () => {
    if (!user) {
      toast.error('You must be logged in to upload.');
      return;
    }
    // The form is a part of the home page
    if (pathname !== '/' && pathname !== '/memes') navigate('/');
    setShowUploadMeme(true);
    closeMobileNav();
  };

  // The rest is in the bottom nav
  const mobileNavItems = username
    ? [
        { name: 'Settings', to: '/profile/settings' },
        ...(isModerator(user) ? [MODERATION] : []),
        CONTACT,
      ]
    : [...LOGGED_OUT, CONTACT];

  useEffect(() => {
    document.body.classList.toggle('fixed', isMobileNavOpen);
  }, [isMobileNavOpen]);

  const desktopLink = ({ name, to }: typeof HOME) => (
    <Link
      key={to}
      to={to}
      aria-current={pathname === to ? 'page' : undefined}
      className={`${linkClassName} ${pathname === to ? currentClassName : 'hover:bg-raised'}`}
    >
      {name}
    </Link>
  );

  return (
    <>
      <nav className="site-nav fixed z-10 w-full border-b border-line bg-card">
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
              aria-label="Mobile menu toggle"
              aria-expanded={isMobileNavOpen}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl
                hover:bg-raised md:hidden"
              onClick={toggleMobileNav}
            >
              <FontAwesomeIcon icon={faBars} />
            </button>
          </div>
        </div>

        <div
          className={`fixed inset-0 z-50 bg-black/50 transition-opacity duration-200 md:hidden
            ${isMobileNavOpen ? '' : 'pointer-events-none opacity-0'}`}
          onClick={closeMobileNav}
          aria-hidden
        />

        <div
          id="mobileNav"
          inert={!isMobileNavOpen}
          className={`${isMobileNavOpen ? '' : 'invisible translate-x-full'} fixed top-0 right-0
            z-100 flex h-dvh w-3/4 max-w-xs flex-col gap-6 overflow-auto rounded-l-2xl bg-card p-5
            transition-[translate,visibility] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]
            motion-reduce:transition-none md:hidden`}
        >
          <div className="flex items-center justify-between">
            <Link aria-label="Home" to="/" reloadDocument>
              <Logo className="h-14" />
            </Link>
            <button
              type="button"
              className="grid h-10 w-10 place-items-center rounded-full text-xl hover:bg-raised"
              aria-label="Close menu"
              onClick={closeMobileNav}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </div>
          <div className="flex flex-col gap-1">
            {mobileNavItems.map(({ name, to }) => (
              <Link
                to={to}
                aria-current={pathname === to ? 'page' : undefined}
                className={`${linkClassName}
                ${pathname === to ? currentClassName : 'hover:bg-raised'}`}
                onClick={closeMobileNav}
                key={to}
              >
                {name}
              </Link>
            ))}
            {username && (
              <button
                type="button"
                className={`${linkClassName} text-left hover:bg-raised`}
                onClick={logout}
              >
                Logout
              </button>
            )}
          </div>
        </div>
      </nav>
      <BottomNav username={username} onUpload={upload} />
    </>
  );
};

export default NavBar;
