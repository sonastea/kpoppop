import { expect, test } from 'vitest';
import { resized, videoPoster } from '../meme';

test('Images are never enlarged, whether they are cropped or not', () => {
  const url = 'https://ik.imagekit.io/qxhlbjhesx/heart.gif';

  expect(resized(url, 640)).toBe(`${url}?tr=w-640,c-at_max`);
  expect(resized(url, 72, 72)).toBe(`${url}?tr=w-72,h-72,c-maintain_ratio_no_enlarge`);
});

test('Uploaded photos and banners are requested from where they can be resized', () => {
  expect(resized('https://images.kpoppop.com/photo.jpg', 150, 150)).toMatch(
    /^https:\/\/ik\.imagekit\.io\/qxhlbjhesx\/photo\.jpg\?tr=/
  );
  // The bucket used for development isn't on ImageKit
  expect(resized('https://test.kpoppop.com/photo.jpg', 150, 150)).toMatch(
    /^https:\/\/test\.kpoppop\.com\/photo\.jpg\?/
  );
});

test('Only videos on ImageKit have a poster', () => {
  expect(videoPoster('https://ik.imagekit.io/qxhlbjhesx/dance.mp4')).toMatch(
    /\/dance\.mp4\/ik-thumbnail\.jpg\?tr=/
  );
  expect(videoPoster('https://example.com/dance.mp4')).toBeUndefined();
});
