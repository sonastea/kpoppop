import { act, render } from 'utils/test-utils';
import { afterEach, expect, test, vi } from 'vitest';
import MemeLazyImage from '../MemeLazyImage';

afterEach(() => {
  vi.restoreAllMocks();
});

const src = 'https://ik.imagekit.io/qxhlbjhesx/dance.mp4';
const renderVideo = (visibleByDefault: boolean) => {
  render(
    <MemeLazyImage id={1} src={src} title="Dance" alt="Dance" visibleByDefault={visibleByDefault} />
  );
  return document.querySelector('video')!;
};

/** They're reduced in the other tests, see setupTests. */
const allowMotion = () =>
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);

test('A video further down only downloads when it gets close, and then plays', () => {
  allowMotion();
  // One waits to download it, and another one to find out its size
  const callbacks: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
  const scrollTo = (isIntersecting: boolean) =>
    callbacks.forEach((callback) => callback([{ isIntersecting }]));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        callbacks.push(callback);
      }
      observe() {}
      disconnect() {}
    }
  );
  const video = renderVideo(false);

  act(() => scrollTo(false));
  expect(video).not.toHaveAttribute('src');
  expect(video).not.toHaveAttribute('poster');

  act(() => scrollTo(true));
  expect(video).toHaveAttribute('src', src);
  expect(video).toHaveAttribute('autoplay');
});

test('Videos only play by themselves for whoever is fine with motion', () => {
  expect(renderVideo(true)).not.toHaveAttribute('autoplay');
});

test('The first videos download right away', () => {
  expect(renderVideo(true)).toHaveAttribute('src', src);
});
