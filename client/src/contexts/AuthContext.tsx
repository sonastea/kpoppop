import { forgetConversations } from 'components/messages/savedConversations';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { toast } from 'react-toastify/unstyled';
import { send } from 'utils/api';

export type User = {
  id?: number;
  discordId?: string;
  username?: string;
  role?: string;
  displayname?: string;
  photo?: string;
  banner?: string;
};

export type LoginFormData = {
  username: string;
  password: string;
  /** Only needed when the API asks for it, after too many wrong passwords. */
  recaptcha?: string;
};

export interface IAuthContext {
  user?: User;
  /** There is no `user` when banned. Until it's checked, `user` is whoever was remembered. */
  session: 'checking' | 'checked' | 'banned';
  login: (data: LoginFormData) => Promise<any>;
  logout: () => void;
  updateUser: (user: User) => void;
}

/** Whether the user can see the moderation tools. The API checks this again. */
export const isModerator = (user?: { role?: string }) =>
  user?.role === 'MODERATOR' || user?.role === 'ADMIN';

const forgetUser = () => {
  localStorage.removeItem('userID');
  localStorage.removeItem('notifiedUserToLogin');
  sessionStorage.removeItem('current-user');
  forgetConversations();
};

/**
 * Starts over as whoever is logged in now, which can be somebody else since another tab. Doesn't
 * remember who it was, so it asks to log in when the API can't say who that is.
 */
export const reloadAsCurrentUser = () => {
  sessionStorage.removeItem('current-user');
  window.location.reload();
};

export const AuthContext = createContext<IAuthContext>({
  session: 'checking',
  login: () => Promise.resolve(),
  logout: () => {},
  updateUser: () => {},
});

type AuthProviderProps = { children: ReactNode; initialUser: User | undefined };

export const AuthProvider = ({ children, initialUser }: AuthProviderProps) => {
  const [user, setUser] = useState(initialUser);
  const [session, setSession] = useState<IAuthContext['session']>('checking');

  const login = useCallback((data: LoginFormData) => send('POST', '/user/login', data), []);

  const logout = useCallback(async () => {
    try {
      const { ok } = await send('POST', '/user/logout');
      if (!ok) throw new Error('Still logged in');
      forgetUser();
      window.location.reload();
    } catch {
      toast.error('Unable to log out. Check your connection and try again.');
    }
  }, []);

  /** Since then, the first check of the session is about who was logged in before. */
  const hasLoggedIn = useRef(false);

  const rememberUser = useCallback((user: User) => {
    sessionStorage.setItem('current-user', JSON.stringify(user));
    // Not there before a Discord account is linked to one of ours
    if (user.id) localStorage.setItem('userID', `${user.id}`);
    else localStorage.removeItem('userID');
    // Not merged, because it can be somebody else than who was remembered
    setUser(user);
  }, []);

  const updateUser = useCallback((user: User) => {
    hasLoggedIn.current = true;
    rememberUser(user);
    // Also when the one before it was banned
    setSession('checked');
  }, []);

  useEffect(() => {
    const getCurrentUser = async () => {
      let isBanned = false;
      try {
        const response = await send('GET', '/auth/session');
        if (!response.ok) throw new Error('Failed to fetch');

        const data = await response.json();
        if (hasLoggedIn.current) return;
        if (data.id || data.discordId) {
          rememberUser(data);
        } else {
          // The API still responds with a 200 when there's no session
          isBanned = data.status === 'BANNED';
          if (initialUser) {
            forgetUser();
            setUser(undefined);
          }
        }
      } catch (error: unknown) {
        if (error instanceof Error && error.message === 'Failed to fetch') {
          toast.error('Unable to reach user session data. Please try again later.');
        }
        if (error instanceof TypeError && error.message === 'Load failed') {
          toast.error('Servers are down. Please try again later.');
        }
      } finally {
        setSession(isBanned ? 'banned' : 'checked');
      }
    };
    getCurrentUser();
  }, []);

  const value = useMemo(
    () => ({ user, session, login, logout, updateUser }),
    [user, session, login, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): IAuthContext => useContext(AuthContext);

export default AuthContext;
