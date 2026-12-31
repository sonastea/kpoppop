import * as fc from 'fast-check';
import { measureImage } from 'src/storage/measure-image';
import { expect, test } from 'vitest';
import { gif, jpeg, png } from './images';

test.each([
  ['PNG', png(1080, 1350)],
  ['GIF', gif(1080, 1350)],
  ['JPEG', jpeg(1080, 1350)],
  ['JPEG that is upside down', jpeg(1080, 1350, 3)],
  ['photo that was stored on its side', jpeg(1350, 1080, 6)],
])('Knows how large a %s shows', (_, image) => {
  expect(measureImage(image)).toEqual({ width: 1080, height: 1350 });
});

test.each([
  ['has no size', png(0, 100)],
  ['is too large to be true', png(2 ** 32 - 1, 100)],
  [
    'is something else',
    Buffer.from('<svg width="10" height="10" xmlns="http://www.w3.org/2000/svg"/>'),
  ],
  ['is empty', Buffer.alloc(0)],
])("Doesn't guess when it %s", (_, image) => {
  expect(measureImage(image)).toEqual({});
});

test('Never fails, whatever somebody uploads', () => {
  const start = fc.constantFrom(png(9, 9), gif(9, 9), jpeg(9, 9), jpeg(9, 9, 6), Buffer.alloc(0));
  const damage = fc.record({ length: fc.nat(80), rest: fc.uint8Array({ maxLength: 200 }) });
  fc.assert(
    fc.property(start, damage, (start, { length, rest }) => {
      const size = measureImage(Buffer.concat([start.subarray(0, length), rest]));
      for (const value of Object.values(size)) {
        expect(Number.isInteger(value)).toBe(true);
        expect(value).toBeGreaterThan(0);
      }
    }),
    { numRuns: 2000 }
  );
});
