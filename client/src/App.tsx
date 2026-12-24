import ErrorPage from 'components/ErrorPage';
import { NotFound } from 'components/Notice';
import { prefetchMeme, prefetchMemes } from 'components/meme/MemeAPI';
import { prefetchUser, prefetchUserSettings } from 'components/user/UserAPI';
import { AuthProvider } from 'contexts/AuthContext';
import useTitle from 'hooks/useTitle';
import { ComponentType } from 'react';
import { Outlet, Params, createBrowserRouter, useMatches } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ToastContainer } from 'react-toastify/unstyled';
import NavBar from './components/NavBar';
import 'react-toastify/ReactToastify.css';

const Layout = () => {
  useTitle((useMatches().slice(-1)[0]?.handle as { title?: string })?.title);

  return (
    <>
      <ToastContainer
        autoClose={4000}
        closeOnClick
        draggable
        hideProgressBar
        position="top-right"
        limit={3}
      />
      <NavBar />
      <main className="mt-nav-mobile w-full pb-(--bottom-nav) sm:mt-nav-larger">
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
 */
const page = (
  title: string | undefined,
  load: () => Promise<{ default: ComponentType }>,
  prefetch?: (params: Params) => void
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
  hydrateFallbackElement: <></>,
});

const memes = page(
  '',
  () => import('components/meme/MemePage'),
  () => prefetchMemes(0)
);
const post = page(
  undefined,
  () => import('components/meme/Post'),
  ({ memeid }) => prefetchMeme(parseInt(memeid!))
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
      {
        path: 'email/verify',
        ...page('Verify your email', () => import('components/user/VerifyEmail')),
      },
      { path: 'user/:username', ...profile },
      { path: 'messages', ...page('Messages', () => import('components/user/Messages')) },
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
