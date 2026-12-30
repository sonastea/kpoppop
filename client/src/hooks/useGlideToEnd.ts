import { RefObject, useCallback, useEffect, useRef } from 'react';
import { reducesMotion } from 'utils/motion';

/** Below 1 it goes a bit too far and comes back, which is the recoil. */
const DAMPING = 0.65;
/** About how long it takes to come back, in seconds. A long way takes more than a new message. */
const responseFor = (distance: number) => 0.45 + Math.min(distance / 6000, 0.35);
/** The furthest it can go too far, in pixels. Otherwise that would be a part of the distance. */
const MAX_RECOIL = 10;
/** How far something on this spring goes for each pixel per second it has when it gets there. */
const recoilOf = (frequency: number) => {
  const rest = Math.sqrt(1 - DAMPING ** 2);
  return Math.exp((-DAMPING / rest) * Math.atan(rest / DAMPING)) / frequency;
};
/** Smaller than a frame, because the spring is less stable with larger steps. In seconds. */
const STEP = 1 / 500;

/**
 * Scrolls a list to its end like something with weight. Browsers take four frames for the height of
 * a message, which looks like it was there all along. It can't be told how long to take either.
 *
 * It goes to wherever the end is by then, so more can be added on the way without starting over. Call
 * `stop` when somebody scrolls.
 */
const useGlideToEnd = (ref: RefObject<HTMLElement | null>) => {
  const frame = useRef(0);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    ref.current?.style.removeProperty('--recoil');
  }, [ref]);

  const glide = useCallback(() => {
    const list = ref.current;
    if (!list || frame.current) return;
    if (reducesMotion()) {
      list.scrollTop = list.scrollHeight;
      return;
    }

    let position = list.scrollTop;
    let velocity = 0;
    let recoil = 0;
    let previous: number | undefined;
    const distance = list.scrollHeight - list.clientHeight - position;
    const frequency = (2 * Math.PI) / responseFor(distance);
    const maxVelocity = MAX_RECOIL / recoilOf(frequency);

    const move = (now: number) => {
      const end = list.scrollHeight - list.clientHeight - recoil;
      // Not all at once after the tab was in the background
      const elapsed = Math.min((now - (previous ?? now - 16)) / 1000, 0.05);
      previous = now;

      for (let time = 0; time < elapsed; time += STEP) {
        const step = Math.min(STEP, elapsed - time);
        const pull = frequency ** 2 * (end - position) - 2 * DAMPING * frequency * velocity;
        velocity += pull * step;
        position += velocity * step;
        if (position >= end && velocity > maxVelocity) {
          // Arrives faster than it can bounce, so the end is where it loses the rest of its speed
          position = end;
          velocity = maxVelocity;
        }
      }

      if (Math.abs(end - position) < 0.5 && Math.abs(velocity) < 15) {
        stop();
        list.scrollTop = end;
        return;
      }
      // There is nothing to scroll to after the end, so it needs some space there meanwhile
      recoil = Math.max(0, Math.round(position - end));
      list.style.setProperty('--recoil', `${recoil}px`);
      list.scrollTop = position;
      frame.current = requestAnimationFrame(move);
    };
    frame.current = requestAnimationFrame(move);
  }, [ref, stop]);

  useEffect(() => stop, [stop]);

  const isGliding = useCallback(() => frame.current !== 0, []);
  return { glide, stop, isGliding };
};

export default useGlideToEnd;
