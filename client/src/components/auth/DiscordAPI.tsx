import { request } from 'utils/api';

export const linkedDiscord = () => request('GET', '/auth/discord/linked');
/** With the password of that account, or `reset` to end it when they don't know it. */
export const linkDiscord = (data: { username?: string; password?: string; reset?: boolean }) =>
  request('PUT', '/auth/discord/link', data);
export const createLocalLinkedUser = (data: { username: string; email: string }) =>
  request('POST', '/auth/discord/register', data);
