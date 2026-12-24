const reducesMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** How small windows next to a button open and close, for `useTransitionStyles`. */
export const popoverTransition = {
  duration: 100,
  initial: () => ({ opacity: 0, ...(!reducesMotion() && { transform: 'scale(0.95)' }) }),
  common: ({ side }: { side: string }) => ({
    transformOrigin: side === 'top' ? 'bottom' : 'top',
  }),
};

/** CSS can't turn off scrolling smoothly when it's a script that asks for it. */
export const smoothly = (): ScrollBehavior => (reducesMotion() ? 'instant' : 'smooth');
