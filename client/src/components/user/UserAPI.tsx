import { anonymous, request } from 'utils/api';

export const fetchUser = (username: string) =>
  request('GET', `/user/${username}`, undefined, anonymous);
export const fetchUserSettings = () => request('GET', '/user/profile/settings');
export const updateProfile = (data: FormData) => request('POST', '/user/update_profile', data);

export const addSocialMediaLink = (data: FormData) => request('PUT', '/user/add_social', data);
export const deleteSocialMediaLink = (uuid: string) =>
  request('DELETE', '/user/delete_social', { uuid });

export const reportComment = (commentId: number, description: string) =>
  request('POST', '/user/report_comment', { commentId, description });
export const reportUser = (user: { id: number; username: string }, description: string) =>
  request('POST', '/user/report', { user, description });

/** The API finds the user by either one. */
type UserQuery = { username?: string; userId?: number };

export const banUser = (user: UserQuery) => request('PUT', '/user/ban_user', user);
export const unbanUser = (user: UserQuery) => request('PUT', '/user/unban_user', user);
export const modUser = (user: UserQuery) => request('PUT', '/user/mod_user', user);
export const unmodUser = (user: UserQuery) => request('PUT', '/user/unmod_user', user);
