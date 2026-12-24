import ErrorPage from 'components/ErrorPage';
import { NotFound } from 'components/Notice';
import { prefetchMeme, prefetchMemes } from 'components/meme/MemeAPI';
import { prefetchUser, prefetchUserSettings } from 'components/user/UserAPI';
import { AuthProvider } from 'contexts/AuthContext';
import { ComponentType } from 'react';
import { Outlet, Params, createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { ToastContainer } from 'react-toastify/unstyled';
import NavBar from './components/NavBar';
import 'react-toastify/ReactToastify.css';

const Layout = () => {
  return (
    <>
      <ToastContainer
        autoClose={1000}
        closeOnClick
        draggable
        hideProgressBar
        position="top-right"
        limit={3}
      />
      <NavBar />
      <div className="mt-nav-mobile w-full pb-(--bottom-nav) sm:mt-nav-larger">
        <Outlet />
      </div>
    </>
  );
};

/**
 * Downloads a page when its route is first visited. `React.lazy` would do this too, but it only
 * starts after the first render and then waits up to 300ms before showing the page.
 *
 * `prefetch` requests what the page needs at the same time, instead of once it has downloaded.
 */
const page = (
  load: () => Promise<{ default: ComponentType }>,
  prefetch?: (params: Params) => void
) => ({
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
  () => import('components/meme/MemePage'),
  () => prefetchMemes(0)
);
const post = page(
  () => import('components/meme/Post'),
  ({ memeid }) => prefetchMeme(parseInt(memeid!))
);
const profile = page(
  () => import('components/user/Profile'),
  ({ username }) => prefetchUser(username!)
);
const settings = page(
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
      { path: 'contact', ...page(() => import('components/ContactUs')) },
      { path: 'login', ...page(() => import('components/user/Login')) },
      { path: 'register', ...page(() => import('components/user/Register')) },
      { path: 'register/redirect', ...page(() => import('components/user/RegisterRedirect')) },
      { path: 'email/verify', ...page(() => import('components/user/VerifyEmail')) },
      { path: 'user/:username', ...profile },
      { path: 'messages', ...page(() => import('components/user/Messages')) },
      { path: 'profile/settings', ...settings },
      {
        path: 'employees-only-do-not-enter',
        ...page(() => import('components/admin/AdminPanel')),
      },
      { path: '*', element: <NotFound /> },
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
