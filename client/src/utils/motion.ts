// The same as in index.css, which scripts can't use
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const EASE_IN_OUT = 'cubic-bezier(0.77, 0, 0.175, 1)';

export const reducesMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How small windows next to a button open and close, for `useTransitionStyles`. */
export const popoverTransition = {
  duration: { open: 150, close: 100 },
  initial: () => ({ opacity: 0, ...(!reducesMotion() && { transform: 'scale(0.95)' }) }),
  common: ({ side }: { side: string }) => ({
    transformOrigin: side === 'top' ? 'bottom' : 'top',
    transitionTimingFunction: 'var(--ease-out)',
  }),
};

/** CSS can't turn off scrolling smoothly when it's a script that asks for it. */
export const smoothly = (): ScrollBehavior => (reducesMotion() ? 'instant' : 'smooth');

/**
 * How the rest of a list makes room when something in it is added, removed or moved. What is added
 * animates itself, because `useAutoAnimate` would keep it hidden for too long.
 */
export const listMotion = { duration: 200, easing: EASE_OUT, animations: { add: false } };

/** For a page that takes the place of another one. */
export const fadeIn = (element: HTMLElement) =>
  element.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: EASE_OUT });

/**
 * Messages that don't fill their list are at the end of it, so they move up for another one. More of
 * these add up, for when the next one comes in before that is done.
 */
export const rise = (list: HTMLElement, distance: number) => {
  moveFrom(list, () => distance);
};

/** Moves what is in a list from where it was, which is as far down from where it is now. */
export const moveFrom = (list: HTMLElement, distanceOf: (item: HTMLElement) => number) => {
  if (reducesMotion()) return;
  // All of them first, it would lay out the list for each one otherwise
  const items = [...list.children].map((item) => [item, distanceOf(item as HTMLElement)] as const);
  for (const [item, distance] of items)
    if (distance)
      item.animate([{ transform: `translateY(${distance}px)` }, { transform: 'none' }], {
        duration: 300,
        easing: EASE_OUT,
        composite: 'add',
      });
};

/**
 * Moves a chat bubble from your side of the conversation to where it is, and out of your color. Only
 * emoji don't have one.
 */
export const slideAcross = (bubble: HTMLElement, isPlain = false) => {
  const row = bubble.closest('li')!.getBoundingClientRect();
  const { left, right } = bubble.getBoundingClientRect();
  // As far from the right as it is from the left now
  const distance = row.right - right - (left - row.left);
  return bubble.animate(
    [
      {
        offset: 0,
        ...(!isPlain && {
          backgroundColor: 'var(--primary)',
          color: 'var(--on-primary)',
          // The corner that points at who wrote it
          borderBottomLeftRadius: '1.25rem',
          borderBottomRightRadius: 'var(--radius-photocard)',
        }),
        ...(!reducesMotion() && { transform: `translateX(${distance}px)` }),
      },
    ],
    { duration: 300, easing: EASE_IN_OUT }
  );
};
