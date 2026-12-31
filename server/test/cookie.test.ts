import request from 'supertest';
import { expect, test, vi } from 'vitest';
import { createApp } from './app';

const START = '/auth/discord/redirect';

// In its own file, because each app replaces what the others use to log in
test('The cookie is only for us, and only there when it is needed', async () => {
  vi.stubEnv('DISCORD_CLIENT_ID', 'client');
  vi.stubEnv('DISCORD_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('DISCORD_CALLBACK_URL', 'https://kpoppop.com/api/auth/discord/redirect');
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('SESSION_SECRET_KEY', 'another secret');
  const production = await createApp({ hasSessions: true });
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('SESSION_SECRET_KEY', 'secret');
  const other = await createApp({ hasSessions: true });
  const get = (url: string, cookie = '') =>
    request(production.server).get(url).set({ 'X-Forwarded-Proto': 'https', Cookie: cookie });

  const [cookie] = (await get(START)).headers['set-cookie'];
  for (const part of ['Domain=.kpoppop.com', 'HttpOnly', 'Secure', 'SameSite=Lax'])
    expect(cookie).toContain(part);
  expect((await get('/auth/session')).headers['set-cookie']).toBeUndefined();
  expect(await production.prisma.session.count()).toBe(1);

  // Signed with the secret, so nobody can make their own
  const { id } = await production.createUser('korra');
  const cookieOf = async (server: typeof other.server) => {
    const { headers } = await request(server).get(START).set('X-Forwarded-Proto', 'https');
    const signed = headers['set-cookie'][0].split(';')[0];
    const sid = /s%3A([^.]+)\./.exec(signed)[1];
    const data = JSON.stringify({ cookie: {}, passport: { user: { id } } });
    const expiresAt = new Date(Date.now() + 60_000);
    await production.prisma.session.deleteMany({ where: { sid } });
    await production.prisma.session.create({ data: { id: sid, sid, data, expiresAt } });
    return signed;
  };
  const own = await cookieOf(production.server);
  const forged = await cookieOf(other.server);
  expect((await get('/auth/session', own)).body).toMatchObject({ username: 'korra' });
  expect((await get('/auth/session', forged)).body).toEqual({ message: 'Invalid session.' });
  await production.close();
  await other.close();
}, 30_000);
