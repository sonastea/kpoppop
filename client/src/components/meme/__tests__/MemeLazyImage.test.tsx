import { act, render } from 'utils/test-utils';
import { expect, test, vi } from 'vitest';
import MemeLazyImage from '../MemeLazyImage';

const src = 'https://ik.imagekit.io/qxhlbjhesx/dance.mp4';
const renderVideo = (visibleByDefault: boolean) => {
  render(
    <MemeLazyImage id={1} src={src} title="Dance" alt="Dance" visibleByDefault={visibleByDefault} />
  );
  return document.querySelector('video')!;
};

test('A video further down only downloads when it gets close, and then plays', () => {
  let scrollTo = (_isIntersecting: boolean) => {};
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
        scrollTo = (isIntersecting) => callback([{ isIntersecting }]);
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

test('The first videos download right away', () => {
  expect(renderVideo(true)).toHaveAttribute('src', src);
});
