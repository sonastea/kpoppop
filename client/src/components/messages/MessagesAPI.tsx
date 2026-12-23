import { anonymous, request } from 'utils/api';

export const findUserIfExists = (username: string) =>
  request('GET', `/user/exists-${username}`, undefined, anonymous);
