import * as fc from 'fast-check';
import { meme } from 'utils/fixtures';
import { act, fireEvent, render, screen } from 'utils/test-utils';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fetchMemes } from '../MemeAPI';
import Memes from '../Memes';

vi.mock('../MemeAPI');
vi.mock('../UploadMeme', () => ({ default: () => null }));
vi.mock('../MemeLazyImage', () => ({ default: () => null }));
vi.mock('../MemeMenu', () => ({ default: () => null }));
vi.mock('../InteractiveButtons', () => ({ default: () => null }));

/** Pages like MemeController.getMemes: newest first, 15 to begin with and then 7 at a time. */
const page = (ids: number[], cursor: number | undefined) =>
  cursor === 0 ? ids.slice(0, 15) : ids.slice(ids.indexOf(cursor!) + 1).slice(0, 7);

const respond = async (ids: number[], cursor: number | undefined) =>
  page(ids, cursor).map((id) => ({ ...meme, id, title: `meme ${id}` }));

const settle = async () => {
  await act(() => new Promise((resolve) => setImmediate(resolve)));
  await act(() => vi.advanceTimersByTimeAsync(2000));
};

const scroll = async () => {
  fireEvent.scroll(window);
  await settle();
};

const shownIds = () =>
  Array.from(document.querySelectorAll('a[href^="/meme/"]'), (link) =>
    Number(link.getAttribute('href')!.split('/')[2])
  );

const newestFirst = (options: fc.UniqueArrayConstraints<number, number>) =>
  fc.uniqueArray(fc.integer({ min: 1, max: 1e6 }), options).map((ids) => ids.sort((a, b) => b - a));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

test('Scrolling shows every meme once and in order, even when some requests fail', async () => {
  const outcome = fc.constantFrom('ok', 'offline', 'server error');

  await fc.assert(
    fc.asyncProperty(
      newestFirst({ maxLength: 40 }),
      fc.array(outcome, { maxLength: 6 }),
      async (ids, outcomes) => {
        const remaining = [...outcomes];
        vi.mocked(fetchMemes).mockImplementation(async (cursor) => {
          const next = remaining.shift();
          if (next === 'offline') throw new TypeError('Failed to fetch');
          if (next === 'server error') return { statusCode: 500, message: 'Internal error' };
          return respond(ids, cursor);
        });
        render(<Memes />);
        await settle();

        const pages = 2 + Math.ceil(ids.length / 7);
        for (let i = 0; i < pages + outcomes.length; i++) await scroll();
        expect(shownIds()).toEqual(ids);

        vi.mocked(fetchMemes).mockClear();
        await scroll();
        expect(fetchMemes).not.toHaveBeenCalled();
      }
    )
  );
});

test('Say so when there are no memes, and let people try again when they won’t load', async () => {
  vi.mocked(fetchMemes).mockRejectedValue(new TypeError('Failed to fetch'));
  render(<Memes />);
  await settle();
  expect(screen.getByText(/^The memes won’t load/)).toBeInTheDocument();

  vi.mocked(fetchMemes).mockResolvedValue([]);
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  expect(screen.getByText(/^No memes yet/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

test('Going back to the feed continues where it was left, unless it had not loaded', async () => {
  const ids = Array.from({ length: 40 }, (_, i) => 100 - i);
  vi.mocked(fetchMemes).mockReturnValue(new Promise(() => {}));
  render(<Memes visit="a" />).unmount();
  vi.mocked(fetchMemes).mockImplementation((cursor) => respond(ids, cursor));
  const first = render(<Memes visit="a" />);
  await settle();
  expect(shownIds()).toEqual(ids.slice(0, 15));
  await scroll();
  first.unmount();

  vi.mocked(fetchMemes).mockClear();
  const second = render(<Memes visit="a" />);
  expect(shownIds()).toEqual(ids.slice(0, 22));
  expect(fetchMemes).not.toHaveBeenCalled();
  await scroll();
  expect(shownIds()).toEqual(ids.slice(0, 29));
  second.unmount();

  // Other ways to get to it show the latest ones
  render(<Memes visit="b" />);
  await settle();
  expect(shownIds()).toEqual(ids.slice(0, 15));
});

test('More memes load at the bottom of the page and not while it is far away', async () => {
  const position = fc.oneof(
    fc.record({ atBottom: fc.constant(true), gap: fc.double({ min: 0, max: 1, noNaN: true }) }),
    fc.record({ atBottom: fc.constant(false), gap: fc.integer({ min: 1000, max: 50000 }) })
  );
  const ids = Array.from({ length: 30 }, (_, i) => 100 - i);
  const scrollHeight = vi.spyOn(document.body, 'scrollHeight', 'get');

  await fc.assert(
    fc.asyncProperty(
      position,
      fc.integer({ min: 0, max: 20000 }),
      async ({ atBottom, gap }, scrollY) => {
        vi.mocked(fetchMemes).mockImplementation((cursor) => respond(ids, cursor));
        render(<Memes />);
        await settle();
        vi.mocked(fetchMemes).mockClear();

        vi.stubGlobal('scrollY', scrollY);
        scrollHeight.mockReturnValue(scrollY + window.innerHeight + gap);
        await scroll();
        expect(fetchMemes).toHaveBeenCalledTimes(atBottom ? 1 : 0);
      }
    )
  );
});
