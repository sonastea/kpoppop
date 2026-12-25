import { anonymous, prefetchable, request } from 'utils/api';
import { hasSavedConversations } from './savedConversations';
import type { UserCardProps } from './UserCard';

export const findUserIfExists = (username: string) =>
  request('GET', `/user/exists-${username}`, undefined, anonymous);

export const fetchUnreadCount = () => request('GET', '/user/messages/unread');

/** Only the latest messages of each conversation. The chat server has all of them. */
const recent = prefetchable<void, UserCardProps[] | { statusCode: number }>(() =>
  request('GET', '/user/messages/recent')
);
export const fetchRecentConversations = recent.load;
export const prefetchRecentConversations = () => {
  if (!hasSavedConversations()) recent.prefetch();
};
