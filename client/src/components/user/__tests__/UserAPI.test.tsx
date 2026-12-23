import { beforeEach, expect, test, vi } from 'vitest';
import { fetchUser, prefetchUser } from '../UserAPI';

const fetch = vi.fn();

beforeEach(() => {
  let requests = 0;
  fetch.mockReset().mockImplementation(async (url: string) => ({
    json: async () => ({ username: url.split('/').pop(), request: ++requests }),
  }));
  vi.stubGlobal('fetch', fetch);
});

test('A prefetched profile is only requested once', async () => {
  prefetchUser('korra');

  expect(await fetchUser('korra')).toMatchObject({ username: 'korra' });
  expect(fetch).toHaveBeenCalledOnce();
});

test('A prefetched profile is not reused for later visits', async () => {
  prefetchUser('korra');
  await fetchUser('korra');

  expect(await fetchUser('korra')).toMatchObject({ request: 2 });
});

test("Another user's prefetched profile is never used", async () => {
  prefetchUser('korra');

  expect(await fetchUser('asami')).toMatchObject({ username: 'asami' });
});

test('An error reaches whoever fetches the prefetched profile', async () => {
  fetch.mockRejectedValue(new TypeError('Failed to fetch'));
  prefetchUser('korra');

  await expect(fetchUser('korra')).rejects.toThrow('Failed to fetch');
});
