import type { MessageProps } from 'components/user/Messages';
import { anonymous, prefetchable, request, requestStatus } from 'utils/api';
import { hasSavedConversations } from './savedConversations';
import type { UserCardProps } from './UserCard';

export const findUserIfExists = (username: string) =>
  request('GET', `/user/exists-${encodeURIComponent(username)}`, undefined, anonymous);

export const fetchUnreadCount = () => request('GET', '/user/messages/unread');

/** Only the latest messages of each conversation. The chat server has more of them. */
const recent = prefetchable<void, UserCardProps[] | { statusCode: number }>(() =>
  request('GET', '/user/messages/recent')
);
export const fetchRecentConversations = recent.load;
export const prefetchRecentConversations = () => {
  if (!hasSavedConversations()) recent.prefetch();
};

/** The messages before the one with this id, oldest first. Rejects when it doesn't work. */
export const fetchOlderMessages = async (
  convid: string,
  before: number
): Promise<MessageProps[]> => {
  const messages = await requestStatus('GET', `/user/messages/${convid}?before=${before}`);
  // An error isn't the same as having no older messages
  if (!Array.isArray(messages)) throw new Error('Unable to load older messages');
  return messages;
};
