import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

test('Looks up who is logged in once for each request, whatever it needs them for', async () => {
  const admin = await app.createUser('admin', { role: 'ADMIN' });
  await app.createUser('korra');
  const { id } = await app.createMeme(admin.id);
  const findFirst = vi.spyOn(app.prisma.user, 'findFirst');

  for (const [method, url, body] of [
    ['put', `/meme/like/${id}`],
    ['put', `/meme/toggle/${id}`],
    ['put', '/user/ban_user', { username: 'korra' }],
    ['get', '/user/profile/settings'],
    ['get', '/user/messages/recent'],
  ] as const) {
    findFirst.mockClear();
    expect((await app.send(method, url, { as: admin, body })).status, url).toBe(200);
    expect(findFirst, url).toHaveBeenCalledTimes(1);
  }
});

test('Does not look for the likes of who is logged out', async () => {
  const korra = await app.createUser('korra');
  const { id } = await app.createMeme(korra.id);
  await app.send('put', `/meme/like/${id}`, { as: korra });
  const findFirst = vi.spyOn(app.prisma.userMemeLike, 'findFirst');

  expect((await app.send('get', `/meme/liked/${id}`)).text).toBe('false');
  expect(findFirst).not.toHaveBeenCalled();
  const [post] = (await app.send('post', '/meme/posts', { body: { cursor: 0 } })).body;
  expect(post).toMatchObject({ id, likes: [], _count: { comments: 0, likes: 1 } });
});
