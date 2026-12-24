import { useSyncExternalStore } from 'react';

const isDark = () => document.documentElement.dataset.theme === 'dark';

const subscribe = (callback: () => void) => {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
};

/** Remembers the other theme. The script in index.html is what applies it. */
export const toggleTheme = () => {
  const change = () => {
    localStorage.setItem('theme', isDark() ? 'light' : 'dark');
    window.dispatchEvent(new Event('themechange'));
  };

  const { matches: reduced } = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced || !document.startViewTransition) change();
  // Toggling again before it's done skips the animation, which rejects
  else document.startViewTransition(change).ready.catch(() => {});
};

/** Follows the system until a theme is picked. */
export const useIsDark = () => useSyncExternalStore(subscribe, isDark);
