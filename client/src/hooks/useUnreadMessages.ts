import { fetchUnreadCount } from 'components/messages/MessagesAPI';
import { useAuth } from 'contexts/AuthContext';
import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { create } from 'zustand';

/** How old the count can get while somebody is looking at the page, in milliseconds. */
const MAX_AGE = 60000;

const useUnread = create(() => ({ count: 0, updatedAt: 0 }));

/** The inbox knows about messages right away, so it says so itself. */
export const setUnreadCount = (count: number) =>
  useUnread.setState({ count, updatedAt: Date.now() });

/** How many messages somebody hasn't read, without having to be connected to the chat. */
const useUnreadMessages = () => {
  const { user, session } = useAuth();
  const { pathname } = useLocation();
  const count = useUnread((state) => state.count);
  const isLoggedIn = session === 'checked' && !!user?.username;
  const shouldAsk = isLoggedIn && pathname !== '/messages';

  useEffect(() => {
    if (!shouldAsk) return;
    let isCurrent = true;
    /** The latest requests that were sent, and that the count is from. */
    let sent = 0;
    let shown = 0;

    const refresh = async () => {
      if (document.hidden) return;
      const request = ++sent;
      try {
        const { count } = await fetchUnreadCount();
        // The inbox can have been opened meanwhile, and a later request can have been faster
        if (!isCurrent || request < shown || typeof count !== 'number') return;
        shown = request;
        setUnreadCount(count);
      } catch {
        // The next time may work, and nobody asked for this
      }
    };
    const refreshWhenOld = () => {
      if (Date.now() - useUnread.getState().updatedAt >= MAX_AGE) refresh();
    };

    refreshWhenOld();
    const timer = setInterval(refresh, MAX_AGE);
    document.addEventListener('visibilitychange', refreshWhenOld);
    return () => {
      isCurrent = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenOld);
    };
  }, [shouldAsk]);

  return isLoggedIn ? count : 0;
};

export default useUnreadMessages;
