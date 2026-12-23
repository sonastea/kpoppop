import { anonymous, request } from 'utils/api';

const requestUser = (username: string) => request('GET', `/user/${username}`, undefined, anonymous);

let prefetched: { username: string; response: ReturnType<typeof requestUser> } | undefined;

/** Requests a profile that is about to be shown. The next `fetchUser` gets its response. */
export const prefetchUser = (username: string) => {
  const response = requestUser(username);
  // Whoever fetches it handles the error, this is for when nobody does
  response.catch(() => {});
  prefetched = { username, response };
};

export const fetchUser = (username: string) => {
  const response = prefetched?.username === username ? prefetched.response : requestUser(username);
  prefetched = undefined;
  return response;
};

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
