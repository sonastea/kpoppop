import { faXmark } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { useAuth } from 'contexts/AuthContext';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { toast } from 'react-toastify/unstyled';
import useUploadMeme from './meme/hooks/useUploadMeme';

// Most of what this needs is for its menu, which is no use when you're logged out
const NavBarLoggedIn = lazy(() => import('./NavBarLoggedIn'));

const HOME = { name: 'Home', to: '/' };
const CONTACT = { name: 'Contact', to: '/contact' };
const LOGGED_OUT = [
  { name: 'Login', to: '/login' },
  { name: 'Register', to: '/register' },
];

const linkClassName = 'p-2 font-semibold border-b-2 duration-150 hover:border-once';

const Logo = ({ className }: { className: string }) => (
  <img src="/images/header_logo.png" alt="Kpoppop Logo" className={`${className} object-contain`} />
);

const NavBar = () => {
  const { user, logout } = useAuth();
  const { setShowUploadMeme } = useUploadMeme();
  const { pathname } = useLocation();
  const [isMobileNavOpen, setMobileNav] = useState(false);
  const username = user?.username;
  const canUploadHere = pathname === '/' || pathname === '/memes';

  const toggleMobileNav = () => setMobileNav((open) => !open);
  const closeMobileNav = () => setMobileNav(false);

  const toggleUploadMemeModal = () => {
    if (!user) {
      toast.error('You must be logged in to upload.');
    } else if (canUploadHere) {
      setShowUploadMeme();
      closeMobileNav();
    }
  };

  const mobileNavItems = username
    ? [
        HOME,
        { name: 'Messages', to: '/messages' },
        { name: 'Profile', to: `/user/${username}` },
        { name: 'Settings', to: '/profile/settings' },
        CONTACT,
      ]
    : [HOME, CONTACT, ...LOGGED_OUT];

  useEffect(() => {
    document.body.classList.toggle('fixed', isMobileNavOpen);
  }, [isMobileNavOpen]);

  const desktopLink = ({ name, to }: typeof HOME) => (
    <Link
      key={to}
      to={to}
      className={`${linkClassName} ${pathname === to ? 'border-once' : 'border-transparent'}`}
    >
      {name}
    </Link>
  );

  return (
    <nav className="site-nav fixed z-10 w-full bg-white shadow-md">
      <div className="mx-auto md:max-w-(--breakpoint-2xl)">
        <div className="flex flex-wrap justify-between overflow-hidden md:overflow-visible">
          <div className="flex shrink-0 space-x-2">
            <Link
              aria-label="Home"
              className="m-2 flex h-10 grow-0 items-center sm:h-16"
              reloadDocument
              to="/"
            >
              <Logo className="h-full w-16 md:w-24" />
            </Link>

            <div className="hidden items-center space-x-1 text-slate-900 md:flex">
              {desktopLink(HOME)}
              {desktopLink(CONTACT)}
              <button
                className={`${linkClassName} border-transparent
                  ${canUploadHere ? '' : 'cursor-not-allowed! border-none text-slate-900/50'}`}
                onClick={toggleUploadMemeModal}
              >
                Upload
              </button>
            </div>
          </div>

          {username ? (
            <Suspense
              fallback={
                <span className="hidden items-center p-2 font-semibold text-once-900 md:flex">
                  {username}
                </span>
              }
            >
              <NavBarLoggedIn username={username} logout={logout} />
            </Suspense>
          ) : (
            <div className="hidden items-center space-x-2 md:flex">
              {LOGGED_OUT.map(desktopLink)}
            </div>
          )}

          <div className="m-2 flex flex-wrap items-center md:hidden">
            {username && <span className="font-semibold text-once-900">{username}</span>}
            <button aria-label="Mobile menu toggle" onClick={toggleMobileNav}>
              <svg
                className={`${isMobileNavOpen ? 'rounded-xl bg-once-200' : ''} ml-1 h-8 w-8`}
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  d="M4 6h16M4 12h16M4 18h16"
                />
              </svg>
            </button>
          </div>

          <div
            className={`${isMobileNavOpen ? 'flex' : 'hidden'} fixed z-50 h-screen w-screen
              bg-transparent backdrop-brightness-50 duration-150 md:hidden`}
            onClick={closeMobileNav}
            aria-label="Toggle mobile nav"
          />

          <div
            id="mobileNav"
            className={`${isMobileNavOpen ? '' : 'translate-x-full duration-100'} fixed right-0
              z-100 h-screen w-3/4 transform overflow-auto rounded-l bg-white py-6 pr-10 pl-6
              shadow-md duration-300 ease-in-out sm:w-64 md:hidden`}
          >
            <Link className="inline-block w-32 sm:w-48" aria-label="Home" to="/">
              <Logo className="h-full w-full" />
            </Link>
            <button
              className="absolute top-4 right-4 sm:top-7 sm:right-6"
              aria-label="Toggle mobile nav"
              onClick={closeMobileNav}
            >
              <FontAwesomeIcon className="text-2xl" icon={faXmark} />
            </button>
            <div className="mt-6 mb-4 h-px w-full bg-gray-300/80" />
            <nav className="flex flex-col overflow-hidden overflow-x-auto">
              {mobileNavItems.map(({ name, to }) => (
                <Link
                  to={to}
                  className={`${
                    pathname === to
                      ? 'rounded-md bg-slate-200/80 font-semibold text-thrice'
                      : 'bg-transparent'
                  } p-2 hover:underline`}
                  onClick={closeMobileNav}
                  key={to}
                  reloadDocument={to === '/'}
                >
                  {name}
                </Link>
              ))}
              {username && (
                <>
                  <button className="flex p-2 hover:underline" onClick={toggleUploadMemeModal}>
                    Upload
                  </button>
                  <button className="flex p-2 hover:underline" onClick={logout}>
                    Logout
                  </button>
                </>
              )}
            </nav>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default NavBar;
