/**
 * React runs effects a moment after what they're about is on the screen, and somebody can press
 * something in between. That only happens now and then in tests, so this can make it happen each time.
 *
 * React keeps the `setImmediate` that is there when it loads, so this has to be imported before it.
 */
export const effects = {
  /** How late they are, in milliseconds. */
  delay: 0,
};

// Not the fake ones of a test
const { setTimeout, setImmediate } = globalThis;

globalThis.setImmediate = (callback) => {
  if (effects.delay) setTimeout(() => setImmediate(callback), effects.delay);
  else setImmediate(callback);
};
