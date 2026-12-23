import ErrorPage from 'components/ErrorPage';
import { prefetchUser } from 'components/user/UserAPI';
import { AuthProvider } from 'contexts/AuthContext';
import { ComponentType } from 'react';
import { Outlet, createBrowserRouter } from 'react-router';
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
      <div className="mt-nav-mobile w-screen sm:mt-nav-larger">
        <Outlet />
      </div>
    </>
  );
};

/**
 * Downloads a page when its route is first visited. `React.lazy` would do this too, but it only
 * starts after the first render and then waits up to 300ms before showing the page.
 */
const page = (load: () => Promise<{ default: ComponentType }>) => ({
  lazy: async () => ({ Component: (await load()).default }),
  // Without this, the nav waits for the page as well
  hydrateFallbackElement: <></>,
});

const memes = page(() => import('components/meme/MemePage'));
const post = page(() => import('components/meme/Post'));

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
      {
        path: 'user/:username',
        // Runs while the page downloads, instead of waiting for it like the page itself would
        loader: ({ params }) => {
          prefetchUser(params.username!);
          return null;
        },
        ...page(() => import('components/user/Profile')),
      },
      { path: 'messages', ...page(() => import('components/user/Messages')) },
      { path: 'profile/settings', ...page(() => import('components/user/EditProfile')) },
      {
        path: 'employees-only-do-not-enter',
        ...page(() => import('components/admin/AdminPanel')),
      },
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
