import { useEffect } from 'react';

const findThumbnail = (url?: string | null) => {
  const id = url && new URL(url).pathname.match(/^\/meme\/(\d+)/)?.[1];
  if (!id) return null;

  // A post can be both in the feed and next to it
  const media = document.querySelectorAll<HTMLElement>(
    `[data-image-id="${id}"] img, video[data-image-id="${id}"], ` +
      `a[href^="/meme/${id}/"] :is(img, video)`
  );
  // It would fly in from somewhere out of sight otherwise
  const isVisible = (element: HTMLElement) => {
    const { top, bottom } = element.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  };
  return Array.from(media).find(isVisible) ?? null;
};

/**
 * Lets the image of a post grow out of its thumbnail, and shrink back into it, by giving the
 * thumbnail of the post that is being opened, or that was left, the same name as in the post.
 */
export const useMemeThumbnails = () => {
  useEffect(() => {
    let named: HTMLElement | null = null;
    const clear = () => named?.style.removeProperty('view-transition-name');

    const animate = (transition: ViewTransition | null, url?: string | null) => {
      // Only one element can have the name. This page can still have one from when it was left.
      clear();
      const thumbnail = transition && findThumbnail(url);
      named = thumbnail;
      if (!thumbnail) return;
      thumbnail.style.setProperty('view-transition-name', 'meme');
    };
    const onSwap = (e: PageSwapEvent) => animate(e.viewTransition, e.activation?.entry?.url);
    const onReveal = (e: PageRevealEvent) => {
      animate(e.viewTransition, window.navigation?.activation?.from?.url);
      e.viewTransition?.finished.finally(clear);
    };

    window.addEventListener('pageswap', onSwap);
    window.addEventListener('pagereveal', onReveal);
    return () => {
      window.removeEventListener('pageswap', onSwap);
      window.removeEventListener('pagereveal', onReveal);
    };
  }, []);
};
