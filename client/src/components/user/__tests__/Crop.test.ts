import * as fc from 'fast-check';
import { expect, test, vi } from 'vitest';
import { cropImage } from '../Crop';

test('A photo is at most 512 pixels, and never enlarged or stretched', async () => {
  vi.stubGlobal(
    'Image',
    class {
      decode = async () => {};
    }
  );
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as any);
  const toBlob = vi
    .spyOn(HTMLCanvasElement.prototype, 'toBlob')
    .mockImplementation((callback, type) => callback(new Blob(['x'], { type })));
  const photo = new File(['x'], 'me.png', { type: 'image/png' });

  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 1, max: 8000 }), async (size) => {
      const cropped = await cropImage('data:', { x: 3, y: 4, width: size, height: size }, photo);
      const { width, height } = toBlob.mock.contexts[
        toBlob.mock.contexts.length - 1
      ] as HTMLCanvasElement;
      const expected = Math.min(size, 512);
      expect([width, height]).toEqual([expected, expected]);
      expect(drawImage.mock.lastCall!.slice(1)).toEqual([3, 4, size, size, 0, 0, width, height]);
      // What it is, not what it was
      expect([cropped.name, cropped.type]).toEqual(['me.png', 'image/jpeg']);
    })
  );
  vi.unstubAllGlobals();
});
