import express from 'express';
import expressSession from 'express-session';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import type { PrismaSessionStore } from 'src/store/prisma-session-store';
import { createDatabase } from './app';

let database: Awaited<ReturnType<typeof createDatabase>>;
let store: PrismaSessionStore;
let server: express.Express;

const maxAge = 60 * 60 * 1000;
const sessions = () => database.prisma.orm.Session.all();

beforeAll(async () => {
  database = await createDatabase();
  // Connects to the database when it's imported
  const { PrismaSessionStore } = await import('src/store/prisma-session-store');
  store = new PrismaSessionStore(database.prisma);

  server = express();
  server.use(
    expressSession({
      store,
      secret: 'secret',
      resave: false,
      saveUninitialized: false,
      cookie: { maxAge },
    })
  );
  server.get('/login', (req, res) => {
    req.session.passport = { user: { id: 1 } };
    res.end();
  });
  server.get('/', (req, res) => void res.json(req.session.passport ?? null));
  server.get('/logout', (req, res) => req.session.destroy(() => res.end()));
});
beforeEach(async () => {
  await database.prisma.orm.Session.where((session) => session.id.isNotNull()).deleteAndCount();
});
afterAll(() => database.stop());

test('Stays logged in until logging out', async () => {
  const visitor = request.agent(server);
  expect((await visitor.get('/')).body).toBeNull();
  expect(await sessions()).toEqual([]);

  await visitor.get('/login');
  expect((await visitor.get('/')).body).toEqual({ user: { id: 1 } });
  expect((await request(server).get('/')).body).toBeNull();

  await visitor.get('/logout');
  expect((await visitor.get('/')).body).toBeNull();
  expect(await sessions()).toEqual([]);
});

test('Is saved like the sessions from before, which others also read', async () => {
  await request(server).get('/login');
  const [session] = await sessions();

  expect(session.id).toBe(session.sid);
  expect(JSON.parse(session.data)).toEqual({
    cookie: {
      originalMaxAge: maxAge,
      expires: expect.any(String),
      httpOnly: true,
      path: '/',
    },
    passport: { user: { id: 1 } },
  });
  expect(Math.abs(session.expiresAt.valueOf() - Date.now() - maxAge)).toBeLessThan(5000);
});

test('Lasts longer with every visit', async () => {
  const visitor = request.agent(server);
  await visitor.get('/login');
  const soon = new Date(Date.now() + 1000);
  const [{ sid }] = await sessions();
  await database.prisma.orm.Session.where({ sid }).updateFirst({ expiresAt: soon });

  await visitor.get('/');
  expect((await sessions())[0].expiresAt.valueOf()).toBeGreaterThan(soon.valueOf() + 1000);
});

test('Ends when it expires', async () => {
  const visitor = request.agent(server);
  await visitor.get('/login');
  await request(server).get('/login');
  const [{ sid }, other] = await sessions();
  await database.prisma.orm.Session.where({ sid }).updateFirst({ expiresAt: new Date(0) });

  expect(await store.load(sid)).toBeUndefined();
  await store.prune();
  expect((await sessions()).map(({ sid }) => sid)).toEqual([other.sid]);
});

test("Isn't brought back by a request that ends after logging out", async () => {
  await request(server).get('/login');
  const [{ sid }] = await sessions();
  const session = (await store.load(sid))!;
  await new Promise((resolve) => store.destroy(sid, resolve));
  await new Promise((resolve) => store.touch(sid, session, resolve));

  expect(await sessions()).toEqual([]);
});

test('Can be saved many times at once', async () => {
  const session = { cookie: { originalMaxAge: maxAge, maxAge } } as expressSession.SessionData;
  const errors = await Promise.all(
    Array.from({ length: 10 }, () => new Promise((resolve) => store.set('sid', session, resolve)))
  );

  expect(errors.filter(Boolean)).toEqual([]);
  expect(await sessions()).toHaveLength(1);
});

test('Posts to approve are sent to the Discord bot', async () => {
  const { prisma, database: postgres } = database;
  const { id: authorId } = await prisma.orm.User.create({ username: 'a', email: 'a@example.com' });
  const received: { title: string }[] = [];
  await postgres.listen('new_meme', (payload) => received.push(JSON.parse(payload)));
  // Through the socket, PGlite doesn't pass notifications on
  await postgres.query(
    `INSERT INTO "kpoppop"."Meme" (title, url, resource, "authorId", flagged)
     VALUES ('Fine', 'a.png', 'URL', $1, false), ('To approve', 'b.png', 'URL', $1, true)`,
    [authorId]
  );

  await expect.poll(() => received).toMatchObject([{ title: 'To approve', authorId }]);
});
