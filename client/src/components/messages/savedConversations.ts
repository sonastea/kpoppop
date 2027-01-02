import type { UserCardProps } from './UserCard';
import type { Pending } from './usePendingMessages';

const KEY = 'conversations';

/** Enough to fill the screen until the chat server has sent the inbox. */
const MESSAGES = 30;

/**
 * The inbox from when this tab last had it, to show something while connecting to the chat. Only in
 * `sessionStorage`, so that messages are gone after closing the tab.
 */
export const getSavedConversations = (userId?: number): UserCardProps[] | undefined => {
  // Logging out in another tab only forgets this one
  if (!userId || localStorage.getItem('userID') !== `${userId}`) return;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY)!);
    if (saved?.userId === userId) return saved.conversations;
  } catch {
    // As if there weren't any
  }
};

export const hasSavedConversations = () => sessionStorage.getItem(KEY) !== null;

/** Writing the whole inbox takes longer than showing a message, so not for each one of a few. */
const SAVE_DELAY = 1000;

let unsaved: { userId: number; conversations: UserCardProps[] } | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

const forgetUnsaved = () => {
  clearTimeout(timer);
  timer = unsaved = undefined;
};

/** Saves what `saveConversations` is still waiting with, for when there may be no later. */
export const flushConversations = () => {
  if (!unsaved) return;
  const { userId, conversations } = unsaved;
  forgetUnsaved();
  try {
    const recent = conversations.map((conversation) => ({
      ...conversation,
      messages: conversation.messages.slice(-MESSAGES),
    }));
    sessionStorage.setItem(KEY, JSON.stringify({ userId, conversations: recent }));
  } catch {
    // There is no space for it, and an old one would be confusing
    sessionStorage.removeItem(KEY);
  }
};

/** Within a second, with the latest ones by then. */
export const saveConversations = (userId: number, conversations: UserCardProps[]) => {
  unsaved = { userId, conversations };
  timer ??= setTimeout(flushConversations, SAVE_DELAY);
};

const PLACE_KEY = 'messages-place';

/** Where somebody was: who they last wrote with, and what they didn't send yet, by who it's for. */
export type Place = { last?: number; drafts: Record<number, string> };

/** For as long as the messages themselves, and no longer. */
export const getSavedPlace = (userId?: number): Place => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PLACE_KEY)!);
    if (userId && saved?.userId === userId) return { last: saved.last, drafts: saved.drafts };
  } catch {
    // As if there wasn't any
  }
  return { drafts: {} };
};

export const savePlace = (userId: number, place: Place) => {
  try {
    sessionStorage.setItem(PLACE_KEY, JSON.stringify({ userId, ...place }));
  } catch {
    // It's still there until they leave the page
  }
};

const UNSENT_KEY = 'messages-unsent';

export type Unsent = Pick<Pending, 'to' | 'convid' | 'content' | 'status'> & {
  isSent?: boolean;
  clientId?: string;
};

/** Your messages that the server hadn't confirmed yet when the page went away. */
export const getUnsent = (userId?: number): Unsent[] => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(UNSENT_KEY)!);
    if (userId && saved?.userId === userId) return saved.messages;
  } catch {
    // As if there weren't any
  }
  return [];
};

export const saveUnsent = (userId: number, messages: Unsent[]) => {
  try {
    if (messages.length) {
      const unsent = messages.map(({ to, convid, content, status, isSent, clientId }) => ({
        to,
        convid,
        content,
        status,
        isSent,
        clientId,
      }));
      sessionStorage.setItem(UNSENT_KEY, JSON.stringify({ userId, messages: unsent }));
    } else sessionStorage.removeItem(UNSENT_KEY);
  } catch {
    // An old one could come back after it was sent
    sessionStorage.removeItem(UNSENT_KEY);
  }
};

/** Also what isn't saved yet, which would come back after logging out otherwise. */
export const forgetConversations = () => {
  forgetUnsaved();
  sessionStorage.removeItem(KEY);
  sessionStorage.removeItem(PLACE_KEY);
  sessionStorage.removeItem(UNSENT_KEY);
};
