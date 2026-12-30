import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import { bannerFor } from '../banner';

test('Every username has a banner that stays the same, and is a valid image', async () => {
  await fc.assert(
    fc.property(fc.string({ unit: 'binary', minLength: 1 }), (username) => {
      const banner = bannerFor(username);
      expect(bannerFor(username)).toBe(banner);

      const svg = decodeURIComponent(banner.match(/^url\("data:image\/svg\+xml,(.*)"\)$/)![1]);
      const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
      expect(document.querySelector('parsererror')).toBeNull();
      expect(svg).not.toMatch(/NaN|undefined/);
      // Two flowers with nine petals, a center, a middle and two rings of nine lights
      expect(document.querySelectorAll('circle')).toHaveLength(2 * 29);
    })
  );
});

test('Different usernames look different', () => {
  const names = ['korra', 'asami', 'mako', 'bolin', 'quora'];
  expect(new Set(names.map(bannerFor)).size).toBe(names.length);
});
