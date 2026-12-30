import * as fc from 'fast-check';
import { expect, test, vi } from 'vitest';

/** Asks for this many frames, each one in the one before it. Resolves in the last one. */
const requestFrames = (count: number, view: Window = window) =>
  new Promise<void>((resolve) => {
    const next = (left: number) => {
      if (left === 0) resolve();
      else view.requestAnimationFrame(() => next(left - 1));
    };
    next(count);
  });

/** Says so instead of waiting for a frame that never comes. */
const outcome = async (frames: Promise<void>) => {
  let timer;
  const tooLate = new Promise((resolve) => (timer = setTimeout(resolve, 5000, 'no frame')));
  try {
    return await Promise.race([frames.then(() => 'drawn'), tooLate]);
  } finally {
    clearTimeout(timer);
  }
};

test('Going back to real timers loses no frames, and runs no timers', async () => {
  const faked = fc.constantFrom<Parameters<typeof vi.useFakeTimers>[0]>(
    undefined,
    { toFake: ['setTimeout'] },
    { toFake: ['setTimeout', 'clearTimeout'] },
    { toFake: ['setTimeout', 'clearTimeout', 'Date'] }
  );

  const frame = document.body.appendChild(document.createElement('iframe'));

  await fc.assert(
    fc.asyncProperty(
      faked,
      fc.nat({ max: 3 }),
      fc.nat({ max: 15 }),
      fc.nat({ max: 40 }),
      fc.boolean(),
      async (faked, before, during, elapsed, losesFocus) => {
        const earlier = requestFrames(before);
        vi.useFakeTimers(faked);
        const later = requestFrames(during);
        // Shares its frames with the page. Its own ones are never fake.
        const framed = requestFrames(during, frame.contentWindow!);
        vi.advanceTimersByTime(elapsed);
        if (losesFocus) {
          // jsdom moves the focus to the page in the next frame
          const button = document.body.appendChild(document.createElement('button'));
          button.focus();
          button.remove();
        }
        const timer = vi.fn();
        setTimeout(timer, 1);
        vi.useRealTimers();
        expect(timer).not.toHaveBeenCalled();

        expect(await outcome(earlier)).toBe('drawn');
        // Without `toFake` the frames are fake too, and gone like any other fake timer
        if (faked) expect(await outcome(later)).toBe('drawn');
        expect(await outcome(framed)).toBe('drawn');
        expect(await outcome(requestFrames(2))).toBe('drawn');
        expect(timer).not.toHaveBeenCalled();
      }
    ),
    {
      // Smaller inputs would fail as well once there are no more frames
      endOnFailure: true,
      examples: [[{ toFake: ['setTimeout', 'clearTimeout'] }, 0, 15, 0, false]],
    }
  );
  frame.remove();
});
