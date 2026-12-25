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

/** Like `request`, for endpoints that only tell with their status that something went wrong. */
export const requestStatus = async (...args: Parameters<typeof send>) => {
  const response = await send(...args);
  const body = await response.json();
  return response.ok ? body : { ...body, statusCode: response.status };
};

/** A request that can start before the page that needs it has downloaded. */
export const prefetchable = <Arg, T>(request: (arg: Arg) => Promise<T>) => {
  let early: { arg: Arg; response: Promise<T> } | undefined;

  return {
    /** The next `load` gets the response of this. */
    prefetch: (arg: Arg) => {
      const response = request(arg);
      // Whoever loads it handles the error, this is for when nobody does
      response.catch(() => {});
      early = { arg, response };
    },
    load: (arg: Arg) => {
      const response = early && early.arg === arg ? early.response : request(arg);
      early = undefined;
      return response;
    },
  };
};

/** Leaves out the session cookie, for endpoints that are the same for everyone. */
export const anonymous: RequestInit = { credentials: 'same-origin' };
