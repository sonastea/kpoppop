import { render, screen } from '@testing-library/react';
import { meme } from 'utils/fixtures';
import { beforeEach, expect, test, vi } from 'vitest';

beforeEach(() => vi.resetModules());

/** Opens the site at this link, and returns which posts it requested. */
const open = async (path: string) => {
  const fetch = vi.fn(async (url: string) =>
    Response.json(/\/meme\/\d+$/.test(url) ? meme : { statusCode: 403 })
  );
  vi.stubGlobal('fetch', fetch);
  window.history.replaceState(null, '', path);
  const { default: App } = await import('App');
  render(<App />);
  return () => fetch.mock.calls.map(([url]) => url).filter((url) => /\/meme\/[^/]+$/.test(url));
};

test.each(['abc', '0', '-1', '2147483648'])('Never requests a post for /meme/%s', async (id) => {
  const requested = await open(`/meme/${id}`);
  expect(await screen.findByText('Meme not found')).toBeInTheDocument();
  expect(requested()).toEqual([]);
});

test('Requests a post once', async () => {
  const requested = await open(`/meme/${meme.id}`);
  expect(await screen.findByRole('heading', { name: meme.title })).toBeInTheDocument();
  expect(requested()).toEqual([expect.stringMatching(/\/meme\/80085$/)]);
});
