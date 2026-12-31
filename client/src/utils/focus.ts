/** Whether what had the focus is gone. Keyboards would start over from somewhere else then. */
export const isFocusLost = () =>
  !document.activeElement || document.activeElement === document.body;

/** Like when a page opens, for when something else takes its place. */
export const focusPage = () => document.getElementById('main')?.focus({ preventScroll: true });
