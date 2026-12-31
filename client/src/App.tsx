import ErrorPage from 'components/ErrorPage';
import { NotFound } from 'components/Notice';
import { prefetchMeme, prefetchMemes } from 'components/meme/MemeAPI';
import { prefetchRecentConversations } from 'components/messages/MessagesAPI';
import MessagesSkeleton from 'components/messages/MessagesSkeleton';
import { prefetchUser, prefetchUserSettings } from 'components/user/UserAPI';
import { AuthProvider } from 'contexts/AuthContext';
import useLoginPrompt from 'hooks/useLoginPrompt';
import useShowNewPage from 'hooks/useShowNewPage';
import useTitle from 'hooks/useTitle';
import { ComponentType, lazy, ReactElement, Suspense, useEffect } from 'react';
import { Outlet, Params, createBrowserRouter, useMatches } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { Slide, ToastContainer } from 'react-toastify/unstyled';
import { isValidId } from 'utils/meme';
import { showToastOfLastPage } from 'utils/nextPageToast';
import NavBar from './components/NavBar';
import 'react-toastify/ReactToastify.css';

const LoginModal = lazy(() => import('components/user/LoginModal'));

const Layout = () => {
  const mainRef = useShowNewPage();
  const isAskingToLogIn = useLoginPrompt((state) => state.prompt !== null);
  useTitle((useMatches().slice(-1)[0]?.handle as { title?: string })?.title);
  useEffect(showToastOfLastPage, []);

  return (
    <>
      <a
        href="#main"
        className="fixed top-2 left-2 z-100 rounded-full bg-ink px-5 py-3 font-bold text-page
          not-focus:sr-only"
      >
        Skip to content
      </a>
      <ToastContainer
        autoClose={4000}
        closeOnClick
        draggable
        hideProgressBar
        position="top-right"
        limit={3}
        transition={Slide}
      />
      <NavBar />
      <Suspense>{isAskingToLogIn && <LoginModal />}</Suspense>
      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        className="mx-auto mt-(--top-nav) w-full max-w-(--shell) pb-(--bottom-nav) outline-none
          md:pl-(--rail)"
      >
        <Outlet />
      </main>
    </>
  );
};

/**
 * Downloads a page when its route is first visited. `React.lazy` would do this too, but it only
 * starts after the first render and then waits up to 300ms before showing the page.
 *
 * Pages without a `title` set their own, with `useTitle`.
 *
 * `prefetch` requests what the page needs at the same time, instead of once it has downloaded.
 *
 * `skeleton` shows while downloading it, when the page is the first one that somebody opens.
 */
const page = (
  title: string | undefined,
  load: () => Promise<{ default: ComponentType }>,
  prefetch?: (params: Params) => void,
  skeleton: ReactElement = <></>
) => ({
  handle: { title },
  lazy: async () => ({ Component: (await load()).default }),
  ...(prefetch && {
    loader: ({ params }: { params: Params }) => {
      prefetch(params);
      return null;
    },
  }),
  // Without this, the nav waits for the page as well
  hydrateFallbackElement: skeleton,
});

const memes = page(
  '',
  () => import('components/meme/MemePage'),
  () => prefetchMemes(0)
);
const post = page(
  undefined,
  () => import('components/meme/Post'),
  ({ memeid }) => {
    const id = parseInt(memeid!);
    if (isValidId(id)) prefetchMeme(id);
  }
);
const profile = page(
  undefined,
  () => import('components/user/Profile'),
  ({ username }) => prefetchUser(username!)
);
const settings = page(
  'Edit profile',
  () => import('components/user/EditProfile'),
  () => prefetchUserSettings()
);
const messages = page(
  'Messages',
  () => import('components/user/Messages'),
  prefetchRecentConversations,
  <MessagesSkeleton />
);

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    ErrorBoundary: ErrorPage,
    children: [
      { index: true, ...memes },
      { path: 'memes', ...memes },
      { path: 'meme/:memeid/', ...post },
      { path: 'meme/:memeid/:title', ...post },
      { path: 'contact', ...page('Contact us', () => import('components/ContactUs')) },
      { path: 'login', ...page('Login', () => import('components/user/Login')) },
      { path: 'register', ...page('Register', () => import('components/user/Register')) },
      {
        path: 'register/redirect',
        ...page('Register', () => import('components/user/RegisterRedirect')),
      },
      { path: 'user/:username', ...profile },
      { path: 'messages', ...messages },
      { path: 'profile/settings', ...settings },
      {
        path: 'employees-only-do-not-enter',
        ...page('Moderation', () => import('components/admin/AdminPanel')),
      },
      { path: '*', handle: { title: 'Page not found' }, element: <NotFound /> },
    ],
  },
]);

const storedUser = sessionStorage.getItem('current-user');
const initialUser = storedUser ? JSON.parse(storedUser) : undefined;

const App = () => (
  <AuthProvider initialUser={initialUser}>
    <RouterProvider router={router} />
  </AuthProvider>
);

export default App;
