import type { UserCardProps } from './UserCard';

const KEY = 'conversations';

/** Enough to fill the screen until the chat server has sent all of them. */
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

export const saveConversations = (userId: number, conversations: UserCardProps[]) => {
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

export const forgetConversations = () => sessionStorage.removeItem(KEY);
