const KEY = 'reloaded-build';

/**
 * A deploy deletes the files of the previous build, which tabs that were already open still ask
 * for. Reloading gets them the new ones.
 */
export const reloadWhenOutdated = (build = import.meta.url) => {
  window.addEventListener('vite:preloadError', () => {
    // It's the same build when reloading didn't help, so something else is wrong
    if (!navigator.onLine || sessionStorage.getItem(KEY) === build) return;
    sessionStorage.setItem(KEY, build);
    // Once the router has changed the URL, so that this opens the page that was asked for
    setTimeout(() => window.location.reload());
  });
};
