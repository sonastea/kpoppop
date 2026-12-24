const KEY = 'return-to';

/** Discord sends everybody back to the same page, so this remembers where they wanted to go. */
export const rememberReturnTo = (path: string) => sessionStorage.setItem(KEY, path);

/** Only works once, so that it can't turn up later. */
export const takeReturnTo = () => {
  const path = sessionStorage.getItem(KEY);
  sessionStorage.removeItem(KEY);
  return path ?? '/';
};
