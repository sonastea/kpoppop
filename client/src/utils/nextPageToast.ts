import { toast } from 'react-toastify/unstyled';

const KEY = 'next-page-toast';

/** For what worked right before a page loads, which would take a toast away before it can be read. */
export const toastOnNextPage = (message: string) => sessionStorage.setItem(KEY, message);

const show = () => {
  const message = sessionStorage.getItem(KEY);
  if (!message) return;
  sessionStorage.removeItem(KEY);
  // The same one when this runs twice
  toast.success(message, { toastId: KEY });
};

/** Shows what the page before this one left. Pages that are prerendered wait until they're opened. */
export const showToastOfLastPage = () => {
  if ('prerendering' in document && document.prerendering)
    document.addEventListener('prerenderingchange', show, { once: true });
  else show();
};
