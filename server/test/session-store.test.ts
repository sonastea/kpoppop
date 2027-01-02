import { Collection } from '@prisma/orm-postgres/orm-client';
import { SessionData } from 'express-session';
import { PrismaSessionStore } from 'src/store/prisma-session-store';
import { promisify } from 'util';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

const MINUTE = 60 * 1000;
const WEEK = 7 * 24 * 60 * MINUTE;

let app: TestApp;
let store: PrismaSessionStore;

beforeAll(async () => {
  app = await createApp();
  store = new PrismaSessionStore(app.prisma as any);
});
beforeEach(async () => {
  await app.reset();
  await app.empty('Session');
});
afterAll(() => app.close());

const get = (sid: string) => promisify(store.get.bind(store))(sid) as Promise<SessionData | null>;
const set = (sid: string, session: object) =>
  promisify(store.set.bind(store))(sid, session as SessionData);
const saved = () => app.prisma.models.Session.first({ sid: 'sid' });

const cookie = { originalMaxAge: WEEK, maxAge: WEEK };
const passport = { user: { discordId: '80085' } };

/** What express-session does for a request that doesn't change the session. */
const visit = async () => {
  const request: any = { sessionID: 'sid' };
  const session = store.createSession(request, await get('sid'));
  session.touch();
  await promisify(store.touch.bind(store))('sid', session);
};

test('Keeps a session the way the chat server reads it', async () => {
  await set('sid', { cookie, passport });
  const { id, data, expiresAt } = await saved();
  expect([id, JSON.parse(data).passport]).toEqual(['sid', passport]);
  expect(Math.abs(+expiresAt - Date.now() - WEEK)).toBeLessThan(MINUTE);
  expect(await get('sid')).toMatchObject({ passport });

  // Again, with something else in it
  await set('sid', { cookie, passport: {} });
  expect((await get('sid')).passport).toEqual({});
  expect(await app.count('Session')).toBe(1);
});

test('Only saves that somebody was here when that makes a difference', async () => {
  await set('sid', { cookie, passport });
  const updateMany = vi.spyOn(Collection.prototype, 'updateAndCount');
  const endsIn = async (time: number) =>
    app.prisma.models.Session.where({ sid: 'sid' }).updateFirst({
      expiresAt: new Date(Date.now() + time),
    });

  await visit();
  await endsIn(WEEK - 59 * MINUTE);
  await visit();
  expect(updateMany).not.toHaveBeenCalled();

  const { data } = await endsIn(WEEK - 61 * MINUTE);
  await visit();
  const session = await saved();
  expect(Math.abs(+session.expiresAt - Date.now() - WEEK)).toBeLessThan(MINUTE);
  expect(session.data).toBe(data);
  await visit();
  expect(updateMany).toHaveBeenCalledTimes(1);
});

test('Does not bring back a session that ended during a request', async () => {
  await set('sid', { cookie, passport });
  await app.prisma.models.Session.where({ sid: 'sid' }).updateAll({
    expiresAt: new Date(Date.now() + MINUTE),
  });
  const session = store.createSession({ sessionID: 'sid' } as any, await get('sid'));
  await promisify(store.destroy.bind(store))('sid');
  const updateMany = vi.spyOn(Collection.prototype, 'updateAndCount');
  session.touch();
  await promisify(store.touch.bind(store))('sid', session);
  expect(updateMany).toHaveBeenCalledTimes(1);
  expect(await app.count('Session')).toBe(0);
});

test('Does not save a session again that ended during a request', async () => {
  await set('sid', { cookie, passport });
  const session = store.createSession({ sessionID: 'sid' } as any, await get('sid'));
  await promisify(store.destroy.bind(store))('sid');
  await set('sid', Object.assign(session, { state: 'changed' }));
  expect(await app.count('Session')).toBe(0);

  // Also when it's as new as the request
  const created = { cookie, passport };
  await set('new', created);
  await promisify(store.destroy.bind(store))('new');
  await set('new', created);
  expect(await app.count('Session')).toBe(0);
});

test('Does not extend a session that expired during a request', async () => {
  await set('sid', { cookie, passport });
  await app.prisma.models.Session.where({ sid: 'sid' }).updateAll({
    expiresAt: new Date(Date.now() + MINUTE),
  });
  const session = store.createSession({ sessionID: 'sid' } as any, await get('sid'));
  await app.prisma.models.Session.where({ sid: 'sid' }).updateAll({
    expiresAt: new Date(Date.now() - 1),
  });
  session.touch();
  await promisify(store.touch.bind(store))('sid', session);
  expect(await get('sid')).toBeNull();

  // Or end it sooner than another request made it
  const later = new Date(Date.now() + 2 * WEEK);
  await app.prisma.models.Session.where({ sid: 'sid' }).updateAll({ expiresAt: later });
  await promisify(store.touch.bind(store))('sid', session);
  expect((await saved()).expiresAt).toEqual(later);
});

test('Only starts a session of a password when the account has one', async () => {
  const { id } = await app.createUser('korra');
  await set('sid', { cookie, passport: { user: { id } } });
  expect(await app.count('Session')).toBe(1);
  await app.prisma.models.User.where({ id }).updateFirst({ password: null });
  for (const user of [{ id }, { id: 404 }])
    await expect(set('other', { cookie, passport: { user } })).rejects.toThrow();
  expect(await app.count('Session')).toBe(1);
});

const stored = (data: string) =>
  app.prisma.models.Session.create({
    id: 'sid',
    sid: 'sid',
    data,
    expiresAt: new Date(Date.now() + WEEK),
  });

test('Loads what the library before this saved', async () => {
  const saved = {
    cookie: {
      originalMaxAge: WEEK,
      expires: new Date(Date.now() + WEEK).toISOString(),
      secure: true,
      httpOnly: true,
      domain: '.kpoppop.com',
      path: '/',
      sameSite: 'lax',
    },
    'oauth2:discord.com': { state: 'state' },
    passport: { user: { id: 1 } },
  };
  await stored(JSON.stringify(saved));
  expect(await get('sid')).toMatchObject({ ...saved, cookie: { originalMaxAge: WEEK } });
});

test.each<[string, unknown]>([
  ['no object', null],
  ['no cookie', { passport }],
  ['a wrong age', { cookie: { originalMaxAge: 'bad' }, passport }],
  ['a wrong maximum age', { cookie: { maxAge: 'bad' }, passport }],
  ...[
    '1',
    1,
    null,
    [1],
    {},
    { id: '1' },
    { id: 1.8 },
    { id: 0 },
    { id: { not: 0 } },
    { discordId: {} },
    { discordId: 80085 },
    { id: 1, discordId: '80085' },
  ].map((user): [string, unknown] => [
    `the user ${JSON.stringify(user)}`,
    { cookie, passport: { user } },
  ]),
])('Is like being logged out with %s in it', async (_, data) => {
  const report = vi.spyOn((store as any).logger, 'error').mockImplementation(() => {});
  await stored(JSON.stringify(data));
  expect(await get('sid')).toBeNull();
  expect(report).toHaveBeenCalledTimes(1);
});

test('Does not log what is in a session', async () => {
  const report = vi.spyOn((store as any).logger, 'error').mockImplementation(() => {});
  await stored('secret');
  expect(await get('sid')).toBeNull();
  expect(report).toHaveBeenCalledTimes(1);
  expect(`${report.mock.calls}`).not.toContain('secret');
});

test('Has nothing for sessions that ended, and deletes only those', async () => {
  await set('sid', { cookie, passport });
  await set('other', { cookie, passport });
  await app.prisma.models.Session.where({ sid: 'sid' }).updateFirst({
    expiresAt: new Date(Date.now() - 1),
  });
  expect(await get('sid')).toBeNull();
  await store.prune();
  expect(await app.prisma.models.Session.select('sid').all()).toEqual([{ sid: 'other' }]);
});

test('Says when the database is down', async () => {
  const error = new Error('Down');
  vi.spyOn(Collection.prototype, 'first').mockRejectedValue(error);
  vi.spyOn(Collection.prototype, 'createAndCount').mockRejectedValue(error);
  vi.spyOn(Collection.prototype, 'deleteAndCount').mockRejectedValue(error);
  const report = vi.spyOn((store as any).logger, 'error').mockImplementation(() => {});

  await expect(get('sid')).rejects.toMatchObject({ status: 503 });
  await expect(set('sid', { cookie, passport })).rejects.toThrow('Down');
  // On a timer, where nothing else would catch it
  await store.prune();
  expect(report).toHaveBeenCalledTimes(2);
});
