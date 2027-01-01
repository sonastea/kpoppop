import { Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

const START = '/auth/discord/redirect';
const INVALID = { message: 'Invalid session.' };

let app: TestApp;

beforeAll(async () => {
  vi.stubEnv('SESSION_SECRET_KEY', 'secret');
  vi.stubEnv('DISCORD_CLIENT_ID', 'client');
  vi.stubEnv('DISCORD_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('DISCORD_CALLBACK_URL', 'https://kpoppop.com/api/auth/discord/redirect');
  app = await createApp({ hasSessions: true });
});
beforeEach(async () => {
  await app.reset();
  await app.prisma.session.deleteMany();
  await app.prisma.discordUser.deleteMany();
  await app.createUser('korra', { password: bcrypt.hashSync('password', 4) });
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
});
afterAll(() => app.close());

const send = (method: 'get' | 'post', url: string, cookie = '') =>
  request(app.server)[method](url).set({ Cookie: cookie, 'X-Forwarded-Proto': 'https' });
const login = (cookie?: string) =>
  send('post', '/user/login', cookie).send({ username: 'korra', password: 'password' });
const cookieOf = ({ headers }: request.Response) => headers['set-cookie']?.[0].split(';')[0];
const sessionOf = async (cookie: string) => (await send('get', '/auth/session', cookie)).body;

/** Comes back from Discord, which doesn't respond until `deny`. */
const waitForDiscord = async (cookie: string) => {
  const { headers } = await send('get', START, cookie);
  const state = new URL(headers.location).searchParams.get('state');
  const asked = Promise.withResolvers<void>();
  const reply = Promise.withResolvers<Response>();
  vi.spyOn(globalThis, 'fetch').mockImplementationOnce(() => {
    asked.resolve();
    return reply.promise;
  });
  const response = send('get', `${START}?code=abc&state=${state}`, cookie).then((res) => res);
  await asked.promise;
  return () => {
    reply.resolve(Response.json({ error: 'invalid_grant' }, { status: 400 }));
    return response;
  };
};

test('Logging in ends the session before it, which somebody else could know', async () => {
  const before = cookieOf(await send('get', START));
  const first = cookieOf(await login(before).expect(201));
  expect(await sessionOf(before)).toEqual(INVALID);
  expect(await sessionOf(first)).toMatchObject({ username: 'korra' });

  const second = cookieOf(await login(first).expect(201));
  expect(await sessionOf(first)).toEqual(INVALID);
  expect(await sessionOf(second)).toMatchObject({ username: 'korra' });
  // The chat server doesn't check whose it is after connecting
  expect(await app.prisma.session.count()).toBe(1);
});

test('Logging in twice at once works', async () => {
  const before = cookieOf(await send('get', START));
  for (const response of await Promise.all([login(before), login(before)])) {
    expect(response.status).toBe(201);
    expect(await sessionOf(cookieOf(response))).toMatchObject({ username: 'korra' });
  }
});

test('Logging out is not undone by a request that ends after it', async () => {
  const cookie = cookieOf(await login());
  const deny = await waitForDiscord(cookie);
  await send('post', '/user/logout', cookie).expect(205);
  const response = await deny();
  expect(response.status).toBe(302);
  // It would replace the one of who logged in since then
  expect(cookieOf(response)).toBeUndefined();
  expect(await sessionOf(cookie)).toEqual(INVALID);
  expect(await app.prisma.session.count()).toBe(0);
});

test('A login that can not be saved fails, and stays that way', async () => {
  const { $transaction } = app.prisma;
  const fail = vi.spyOn(app.prisma, '$transaction').mockRejectedValueOnce(new Error('Down'));
  const response = await login();
  expect(response.status).toBe(500);
  expect(cookieOf(response)).toBeUndefined();
  expect(await app.prisma.session.count()).toBe(0);

  fail.mockImplementation($transaction.bind(app.prisma));
  expect((await login()).status).toBe(201);
});

test('Does not say that you are logged out when it could not look', async () => {
  const cookie = cookieOf(await login());
  const down = vi.spyOn(app.prisma.session, 'findUnique').mockRejectedValue(new Error('Down'));
  for (const [method, url] of [
    ['get', '/auth/session'],
    ['get', '/user/profile/settings'],
    ['post', '/user/logout'],
  ] as const) {
    const response = await send(method, url, cookie);
    expect([url, response.status, cookieOf(response)]).toEqual([url, 503, undefined]);
  }
  // Doesn't need to look
  expect(await sessionOf('')).toEqual(INVALID);
  down.mockRestore();
  expect(await sessionOf(cookie)).toMatchObject({ username: 'korra' });
});

test('Lets the site read the response when it could not look', async () => {
  const cookie = cookieOf(await login());
  vi.spyOn(app.prisma.session, 'findUnique').mockRejectedValue(new Error('Down'));
  const { status, headers } = await send('get', '/auth/session', cookie).set(
    'Origin',
    'https://kpoppop.com'
  );
  expect(status).toBe(503);
  expect(headers).toMatchObject({
    'access-control-allow-origin': 'https://kpoppop.com',
    'access-control-allow-credentials': 'true',
  });
});

test('Logging out late keeps the cookie of who logged in since then', async () => {
  const before = cookieOf(await login());
  const after = cookieOf(await login(before));
  const response = await send('post', '/user/logout', before);
  expect([response.status, cookieOf(response)]).toEqual([205, undefined]);
  expect(await sessionOf(after)).toMatchObject({ username: 'korra' });
});

test('Everybody can log out, also twice or when banned', async () => {
  const cookie = cookieOf(await login());
  await app.prisma.user.updateMany({ data: { status: 'BANNED' } });
  const response = await send('post', '/user/logout', cookie).expect(205);
  expect(cookieOf(response)).toBe('connect.sid=');
  expect(await app.prisma.session.count()).toBe(0);
  await send('post', '/user/logout', cookie).expect(205);
});

test('Taking over an account ends its sessions, or does nothing', async () => {
  const cookie = cookieOf(await login());
  await app.prisma.discordUser.create({ data: { discordId: '80085', accessToken: 'token' } });
  await app.prisma.$executeRawUnsafe(`CREATE FUNCTION fail() RETURNS trigger LANGUAGE plpgsql
    AS $$ BEGIN RAISE 'Down'; END $$`);
  await app.prisma.$executeRawUnsafe(
    'CREATE TRIGGER fail BEFORE DELETE ON "Session" EXECUTE FUNCTION fail()'
  );
  const { DiscordAuthService } = await import('src/auth/discord.service');
  const service = new DiscordAuthService(app.prisma as any);
  const take = () =>
    service.linkUserToDiscord({ username: 'korra', email: 'korra@example.com' }, '80085', {
      reset: true,
    });
  await expect(take()).rejects.toThrow('Down');
  expect(await sessionOf(cookie)).toMatchObject({ username: 'korra' });

  await app.prisma.$executeRawUnsafe('DROP FUNCTION fail CASCADE');
  expect(await take()).toEqual({ linked: true });
  expect(await sessionOf(cookie)).toEqual(INVALID);
  expect(await app.prisma.session.count()).toBe(0);
});
