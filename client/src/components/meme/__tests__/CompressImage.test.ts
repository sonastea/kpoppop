import imageCompression from 'browser-image-compression';
import { expect, test, vi } from 'vitest';
import { MAX_UPLOAD_SIZE } from 'utils/meme';
import { compressImage } from '../CompressImage';

vi.mock('browser-image-compression');

const image = new File(['original'], 'a.png', { type: 'image/png' });

test('Asks for less than what the API allows', async () => {
  vi.mocked(imageCompression).mockResolvedValue(new File(['small'], 'b.png'));
  const compressed = await compressImage(image, 1920);
  expect([await compressed.text(), compressed.name, compressed.type]).toEqual([
    'small',
    'a.png',
    'image/png',
  ]);
  const options = vi.mocked(imageCompression).mock.calls[0][1];
  expect(options.maxWidthOrHeight).toBe(1920);
  expect(options.maxSizeMB! * 1024 * 1024).toBeLessThanOrEqual(MAX_UPLOAD_SIZE);
});

test('Uses the original when that fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(imageCompression).mockRejectedValue(new Error());
  expect(await compressImage(image)).toBe(image);
});
