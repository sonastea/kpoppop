import type { UserCardProps } from './UserCard';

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
    forgetConversations();
  }
};

/** Within a second, with the latest ones by then. */
export const saveConversations = (userId: number, conversations: UserCardProps[]) => {
  unsaved = { userId, conversations };
  timer ??= setTimeout(flushConversations, SAVE_DELAY);
};

/** Also what isn't saved yet, which would come back after logging out otherwise. */
export const forgetConversations = () => {
  forgetUnsaved();
  sessionStorage.removeItem(KEY);
};
