import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { gradientFor } from '../gradient';

test('Every username has a gradient from purple to peach that stays the same', () => {
  fc.assert(
    fc.property(fc.string({ unit: 'binary', minLength: 1 }), (username) => {
      const gradient = gradientFor(username);
      expect(gradientFor(username)).toBe(gradient);

      const hues = Array.from(gradient.matchAll(/hsl\((\d+) /g), ([, hue]) => Number(hue));
      expect(hues).toHaveLength(4);
      for (const hue of hues) expect(hue >= 285 && hue < 385).toBe(true);
    })
  );
});

test('Different usernames look different', () => {
  const names = ['korra', 'asami', 'mako', 'bolin', 'quora'];
  expect(new Set(names.map(gradientFor)).size).toBe(names.length);
});
