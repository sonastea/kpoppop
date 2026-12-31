import { expect, test, vi } from 'vitest';
import { knownRatio, mediaRatio, rememberRatio, resized, videoPoster } from '../meme';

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

test('Pictures are only measured when their post does not say how large they are', async () => {
  const { Image } = window;
  const measured: string[] = [];
  vi.stubGlobal(
    'Image',
    class {
      naturalWidth = 64;
      naturalHeight = 32;
      onload?: () => void;
      set src(url: string) {
        measured.push(url);
        queueMicrotask(() => this.onload?.());
      }
    }
  );
  rememberRatio({ url: '/new.png', width: 1080, height: 1350 });
  rememberRatio({ url: '/old.png', width: null, height: null });
  // An older API
  rememberRatio({ url: '/older.png' });

  expect(knownRatio('/new.png')).toBe(0.8);
  expect(await mediaRatio('/new.png')).toBe(0.8);
  expect(measured).toEqual([]);
  expect(await mediaRatio('/old.png')).toBe(2);
  expect(await mediaRatio('/older.png')).toBe(2);
  expect(measured).toHaveLength(2);
  vi.stubGlobal('Image', Image);
});
