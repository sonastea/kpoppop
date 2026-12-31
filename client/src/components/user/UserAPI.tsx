import { anonymous, prefetchable, request, requestStatus } from 'utils/api';
import type { Post } from './Profile';

const user = prefetchable((username: string) =>
  request('GET', `/user/${username}`, undefined, anonymous)
);
export const { prefetch: prefetchUser, load: fetchUser } = user;

/** The posts of a user before the one with this id, newest first. Rejects when it doesn't work. */
export const fetchOlderPosts = async (userId: number, before: number): Promise<Post[]> => {
  const url = `/user/id-${userId}/memes?before=${before}`;
  const posts = await request('GET', url, undefined, anonymous);
  if (!Array.isArray(posts)) throw new Error('Unable to load more posts');
  return posts;
};

const settings = prefetchable<void, any>(() => request('GET', '/user/profile/settings'));
export const { prefetch: prefetchUserSettings, load: fetchUserSettings } = settings;

export const updateProfile = (data: FormData) => request('POST', '/user/update_profile', data);

export const setShowSeen = (showSeen: boolean) => request('PUT', '/user/show_seen', { showSeen });

export const addSocialMediaLink = (data: FormData) => request('PUT', '/user/add_social', data);
export const deleteSocialMediaLink = (uuid: string) =>
  request('DELETE', '/user/delete_social', { uuid });

export const reportComment = (commentId: number, description: string) =>
  requestStatus('POST', '/user/report_comment', { commentId, description });
export const reportUser = (user: { id: number; username: string }, description: string) =>
  requestStatus('POST', '/user/report', { user, description });

/** The API finds the user by either one. */
type UserQuery = { username?: string; userId?: number };

export const banUser = (user: UserQuery) => request('PUT', '/user/ban_user', user);
export const unbanUser = (user: UserQuery) => request('PUT', '/user/unban_user', user);
export const modUser = (user: UserQuery) => request('PUT', '/user/mod_user', user);
export const unmodUser = (user: UserQuery) => request('PUT', '/user/unmod_user', user);
