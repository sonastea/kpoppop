import { forbidden } from 'utils/fixtures';
import { expect, test, vi } from 'vitest';
import { fetchOlderMessages } from '../MessagesAPI';

const respond = (body: unknown, status = 200) => {
  const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

test('Asks for the messages before another one', async () => {
  const fetch = respond([{ id: 4 }]);
  expect(await fetchOlderMessages('c2', 5)).toEqual([{ id: 4 }]);
  expect(fetch.mock.calls[0][0]).toMatch(/\/user\/messages\/c2\?before=5$/);
});

test.each([
  [403, forbidden],
  [404, { statusCode: 404 }],
  [500, []],
])('An error is not the same as no older messages (%s)', async (status, body) => {
  respond(body, status);
  await expect(fetchOlderMessages('c2', 5)).rejects.toThrow();
});
