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
  // With a function, others look for a user with what they have
  const where = vi.spyOn(app.prisma.models.User, 'where');
  const lookups = () => where.mock.calls.filter(([filter]) => typeof filter === 'function');

  for (const [method, url, body] of [
    ['put', `/meme/like/${id}`],
    ['put', `/meme/toggle/${id}`],
    ['put', '/user/ban_user', { username: 'korra' }],
    ['get', '/user/profile/settings'],
    ['get', '/user/messages/recent'],
  ] as const) {
    where.mockClear();
    expect((await app.send(method, url, { as: admin, body })).status, url).toBe(200);
    expect(lookups(), url).toHaveLength(1);
  }
});

test('Does not look for the likes of who is logged out', async () => {
  const korra = await app.createUser('korra');
  const { id } = await app.createMeme(korra.id);
  await app.send('put', `/meme/like/${id}`, { as: korra });
  const where = vi.spyOn(app.prisma.models.UserMemeLike, 'where');

  expect((await app.send('get', `/meme/liked/${id}`)).text).toBe('false');
  expect(where).not.toHaveBeenCalled();
  const [post] = (await app.send('post', '/meme/posts', { body: { cursor: 0 } })).body;
  expect(post).toMatchObject({ id, likes: [], _count: { comments: 0, likes: 1 } });
});
