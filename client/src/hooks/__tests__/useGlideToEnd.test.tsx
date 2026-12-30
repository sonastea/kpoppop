import { renderHook } from '@testing-library/react';
import * as fc from 'fast-check';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import useGlideToEnd from '../useGlideToEnd';

const FRAME = 16;
const VISIBLE = 500;

/** A list that scrolls like the one of a browser, not further than what is in it. */
const listOf = (content: number) => {
  const list = document.createElement('ul');
  let top = 0;
  const recoil = () => parseFloat(list.style.getPropertyValue('--recoil')) || 0;
  const size = { content };
  const end = () => size.content + recoil() - VISIBLE;
  Object.defineProperties(list, {
    clientHeight: { value: VISIBLE },
    scrollHeight: { get: () => size.content + recoil() },
    scrollTop: { get: () => top, set: (value) => (top = Math.max(0, Math.min(value, end()))) },
  });
  list.scrollTop = content;
  return { list, size, end: () => size.content - VISIBLE };
};

const setup = (content: number) => {
  const { list, ...rest } = listOf(content);
  const { result, unmount } = renderHook(() => useGlideToEnd({ current: list }));
  /** Where it is on each frame. */
  const run = (frames: number) =>
    Array.from({ length: frames }, () => {
      vi.advanceTimersByTime(FRAME);
      return list.scrollTop;
    });
  return { list, run, unmount, ...rest, ...result.current };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('Takes some frames, goes a bit too far, and always ends up at the end', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: 30, max: 20000 }), (added) => {
      const { list, size, end, glide, isGliding, run } = setup(1000);
      const start = list.scrollTop;
      size.content += added;
      glide();
      // Where it was until then is what is painted first
      expect(list.scrollTop).toBe(start);

      const positions = run(150);
      expect(positions.findIndex((top) => top >= end())).toBeGreaterThan(8);
      const furthest = Math.max(...positions) - end();
      expect(furthest).toBeGreaterThanOrEqual(1);
      expect(furthest).toBeLessThanOrEqual(10.5);

      expect(isGliding()).toBe(false);
      expect(list.scrollTop).toBe(end());
      expect(list.style.getPropertyValue('--recoil')).toBe('');
    })
  );
});

test('Keeps its speed when more is added on the way', () => {
  const { list, size, end, glide, run } = setup(1000);
  size.content += 100;
  glide();
  const [a, b] = run(6).slice(-2);
  size.content += 100;
  glide();
  const [c] = run(1);
  expect(c - b).toBeGreaterThanOrEqual(b - a);
  run(150);
  expect(list.scrollTop).toBe(end());
});

test('Stays where it is after stopping, also when the list is gone', () => {
  const { list, size, glide, stop, run, unmount } = setup(1000);
  size.content += 1000;
  glide();
  run(5);
  stop();
  const top = list.scrollTop;
  run(20);
  expect(list.scrollTop).toBe(top);

  glide();
  unmount();
  run(20);
  expect(list.scrollTop).toBe(top);
});

test('Is there right away with reduced motion', () => {
  vi.mocked(window.matchMedia).mockReturnValue({ matches: true } as MediaQueryList);
  const { list, size, end, glide, isGliding } = setup(1000);
  size.content += 1000;
  glide();
  expect(list.scrollTop).toBe(end());
  expect(isGliding()).toBe(false);
});
