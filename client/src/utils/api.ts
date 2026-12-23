import { API_URL } from 'Global.d';

/** Calls the API with the session cookie. Bodies are sent as JSON unless they are a `FormData`. */
export const send = (method: string, path: string, body?: unknown, init?: RequestInit) =>
  fetch(`${API_URL}${path}`, {
    method,
    credentials: 'include',
    ...(body instanceof FormData
      ? { body }
      : body !== undefined && {
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
    ...init,
  });

/** Like `send`, but resolves to the parsed response. */
export const request = async (...args: Parameters<typeof send>) => (await send(...args)).json();

/** Leaves out the session cookie, for endpoints that are the same for everyone. */
export const anonymous: RequestInit = { credentials: 'same-origin' };
