import * as fc from 'fast-check';
import { MAX_ID } from 'src/validation';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

type Method = 'get' | 'post' | 'put' | 'delete';

/** With `:id` for a number, and `:text` for anything else. */
const ROUTES: [Method, string][] = [
  ['post', '/meme/posts'],
  ['get', '/meme/popular'],
  ['get', '/meme/:id'],
  ['get', '/meme/:id/preview'],
  ['get', '/meme/likes/:id'],
  ['get', '/meme/liked/:id'],
  ['get', '/meme/comment/:id'],
  ['get', '/meme/comments/:id'],
  ['put', '/meme/like/:id'],
  ['delete', '/meme/like/:id'],
  ['post', '/meme/comment/:id'],
  ['put', '/meme/edit/:id'],
  ['put', '/meme/delete/:id'],
  ['delete', '/meme/delete/:id'],
  ['put', '/meme/remove/:id'],
  ['put', '/meme/toggle/:id'],
  ['put', '/meme/hide_meme'],
  ['put', '/meme/show_meme'],
  ['post', '/meme/report'],
  ['post', '/meme/submit'],
  ['post', '/user/register'],
  ['post', '/user/login'],
  ['post', '/user/logout'],
  ['get', '/user/profile/settings'],
  ['post', '/user/update_profile'],
  ['put', '/user/show_seen'],
  ['get', '/user/messages/unread'],
  ['get', '/user/messages/recent'],
  ['get', '/user/messages/:text'],
  ['get', '/user/exists-:text'],
  ['get', '/user/id-:id'],
  ['get', '/user/id-:id/memes?before=6'],
  ['get', '/user/:text'],
  ['put', '/user/add_social'],
  ['delete', '/user/delete_social'],
  ['post', '/user/report_comment'],
  ['post', '/user/report'],
  ['put', '/user/mod_user'],
  ['put', '/user/unmod_user'],
  ['put', '/user/ban_user'],
  ['put', '/user/unban_user'],
  ['get', '/auth/session'],
  ['get', '/auth/discord/linked'],
  ['put', '/auth/discord/link'],
  ['post', '/auth/discord/register'],
];

const isId = (text: string) => /^\d+$/.test(text) && +text >= 1 && +text <= MAX_ID;

const someId = fc.oneof(
  { weight: 4, arbitrary: fc.integer({ min: 1, max: 6 }).map(String) },
  fc.constantFrom('0', '-1', '1.5', '1e3', 'NaN', 'undefined', '12abc', `${MAX_ID}`),
  fc.bigInt({ min: 2n ** 31n }).map(String),
  fc.string({ minLength: 1 })
);
const someText = fc.oneof(
  fc.constantFrom('korra', 'asami', 'nobody', '\0', 'a\0b', '%', '../..', '🍭'.repeat(700)),
  fc.string({ unit: 'binary', minLength: 1 })
);
const uuid = '00000000-0000-4000-8000-000000000000';

/** Right, almost right, or nothing like it. */
const someValue = fc.oneof(
  fc.integer({ min: -1, max: 6 }),
  someId,
  someText,
  fc.constantFrom<unknown>(null, true, uuid, 'https://example.com', 2 ** 31, 2 ** 60, 0.5, {}, []),
  fc.jsonValue()
);
const FIELDS = {
  cursor: someValue,
  comment: someValue,
  memeId: someValue,
  id: someValue,
  description: someValue,
  title: someValue,
  flagged: someValue,
  username: someValue,
  password: someValue,
  email: someValue,
  recaptcha: fc.constantFrom('solved', 'wrong'),
  displayname: someValue,
  showSeen: someValue,
  url: someValue,
  uuid: someValue,
  commentId: someValue,
  userId: someValue,
  user: fc.oneof(someValue, fc.record({ id: someValue, username: someValue })),
};
const someBody = fc.oneof(
  { weight: 6, arbitrary: fc.record(FIELDS, { requiredKeys: [] }) },
  fc.constant(undefined),
  fc.array(fc.jsonValue()),
  fc.object()
);

const setUp = async () => {
  await app.reset();
  const admin = await app.createUser('admin', { role: 'ADMIN' });
  const korra = await app.createUser('korra');
  const asami = await app.createUser('asami', {
    discord: (discord) => discord.create({ discordId: 'asami' }),
  });
  await app.prisma.models.DiscordUser.create({ discordId: 'new' });
  for (const { id: authorId } of [korra, asami]) {
    const { id: memeId } = await app.createMeme(authorId);
    await app.prisma.models.Comment.create({ memeId, userId: korra.id, text: 'Nice' });
    await app.prisma.models.UserMemeLike.create({ memeId, userId: korra.id });
  }
  await app.prisma.models.ReportComment.create({
    commentId: 1,
    reporterId: asami.id,
    description: 'spam',
  });
  return {
    nobody: undefined,
    admin,
    korra,
    asami: { discordId: 'asami' },
    // Logged in with Discord, but didn't choose a username yet
    new: { discordId: 'new' },
    // Their account was deleted
    deleted: { id: 404 },
    deletedDiscord: { discordId: 'deleted' },
  };
};

const someone = fc.constantFrom(
  ...(['nobody', 'admin', 'korra', 'asami', 'new', 'deleted', 'deletedDiscord'] as const)
);

test('No request makes the server fail, whoever sends it', async () => {
  // Discord is down
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'));
  const request = fc.record({
    route: fc.constantFrom(...ROUTES),
    who: someone,
    id: someId,
    text: someText,
    query: fc.option(someId, { nil: undefined }),
    body: someBody,
  });

  await fc.assert(
    fc.asyncProperty(fc.array(request, { minLength: 1, maxLength: 12 }), async (requests) => {
      const people = await setUp();
      for (const { route, who, id, text, query, body } of requests) {
        const [method, path] = route;
        const url = path
          .replace(':id', () => encodeURIComponent(id.toWellFormed()))
          .replace(':text', () => encodeURIComponent(text.toWellFormed()))
          .concat(query === undefined ? '' : `?before=${encodeURIComponent(query.toWellFormed())}`);
        const response = await app.send(method, url, {
          as: people[who],
          body: method === 'get' ? undefined : (body as object),
        });
        // Only when Discord can't be asked who somebody is
        const isDiscord = path.startsWith('/auth/discord/') && ['new', 'asami'].includes(who);
        const allowed = isDiscord ? [503] : [];
        if (!allowed.includes(response.status))
          expect(response.status, `${method} ${url}: ${response.text}`).toBeLessThan(500);
        // The site reads each response as JSON
        if (response.status !== 205 && !path.endsWith('/preview'))
          expect(() => JSON.parse(response.text), `${method} ${url}`).not.toThrow();
      }
    }),
    { numRuns: 400 }
  );
}, 120_000);

test('What can not be an ID is a bad request everywhere, and what can be never is', async () => {
  const routes = ROUTES.filter(([, path]) => path.includes(':id'));
  const { admin } = await setUp();
  await fc.assert(
    fc.asyncProperty(fc.constantFrom(...routes), someId, async ([method, path], id) => {
      // These would be another path
      fc.pre(!/^\.{1,2}$/.test(id) && (id !== 'popular' || path !== '/meme/:id'));
      const url = path.replace(':id', () => encodeURIComponent(id.toWellFormed()));
      const body = method === 'get' ? undefined : { comment: 'Nice' };
      const { status } = await app.send(method, url, { as: admin, body });
      expect(status === 400, `${method} ${url}`).toBe(!isId(id));
    }),
    { numRuns: 300 }
  );
}, 60_000);

test.each(['{', '"text"', 'null', '{"comment":'])(
  'Malformed JSON %s is a bad request',
  async (json) => {
    const korra = await app.createUser('korra');
    const { id } = await app.createMeme(korra.id);
    const response = await app
      .send('post', `/meme/comment/${id}`, { as: korra })
      .type('json')
      .send(json);
    expect(response.status).toBe(400);
  }
);

describe('What is stored', () => {
  test('Is a comment as it was written, for as many characters as fit', async () => {
    const korra = await app.createUser('korra');
    const { id: memeId } = await app.createMeme(korra.id);
    const comment = fc.oneof(
      fc.string({ unit: 'binary', minLength: 1 }),
      fc
        .tuple(fc.constantFrom('a', '하', '🍭'), fc.integer({ min: 636, max: 644 }))
        .map(([character, length]) => character.repeat(length))
    );

    await fc.assert(
      fc.asyncProperty(comment, comment, async (written, edited) => {
        const fits = (text: string) => [...text].length <= 640 && !text.includes('\0');
        const added = await app.send('post', `/meme/comment/${memeId}`, {
          as: korra,
          body: { comment: written },
        });
        expect(added.status).toBe(fits(written) ? 201 : 400);
        if (!fits(written)) return;
        expect(added.body.text).toBe(written);

        const { id } = added.body;
        const change = { as: korra, body: { comment: edited } };
        const { status } = await app.send('put', `/meme/edit/${id}`, change);
        expect(status).toBe(fits(edited) ? 200 : 400);
        const stored = await app.prisma.models.Comment.first({ id });
        expect(stored).toMatchObject(
          fits(edited) ? { text: edited, edited: true } : { text: written, edited: false }
        );
      })
    );
  }, 30_000);
});

/** Everything that people do at the same time or twice, compared to a list of who did what. */
test('Likes are counted once, no matter how often or how quickly somebody clicks', async () => {
  const action = fc.record({
    isLike: fc.boolean(),
    person: fc.nat({ max: 2 }),
    meme: fc.nat({ max: 1 }),
    times: fc.integer({ min: 1, max: 4 }),
  });

  await fc.assert(
    fc.asyncProperty(fc.array(action, { maxLength: 8 }), async (actions) => {
      await app.reset();
      const people = [await app.createUser('a'), await app.createUser('b')];
      await app.createUser('c', { discord: (discord) => discord.create({ discordId: 'c' }) });
      const sessions = [...people, { discordId: 'c' }];
      const memes = [await app.createMeme(people[0].id), await app.createMeme(people[1].id)];
      const liked = memes.map(() => new Set<number>());

      for (const { isLike, person, meme, times } of actions) {
        const url = `/meme/like/${memes[meme].id}`;
        const as = sessions[person];
        const responses = await Promise.all(
          Array.from({ length: times }, () => app.send(isLike ? 'put' : 'delete', url, { as }))
        );
        expect(responses.map(({ status }) => status)).toEqual(Array(times).fill(200));
        const worked = responses.filter(
          ({ body }) => body.LikeMeme === true || body.UnlikeMeme === true
        );
        if (isLike) expect(worked).toHaveLength(times);
        else expect(worked).toHaveLength(liked[meme].has(person) ? 1 : 0);
        liked[meme][isLike ? 'add' : 'delete'](person);
      }

      for (const [i, { id }] of memes.entries()) {
        const total = await app.send('get', `/meme/likes/${id}`);
        expect(Number(total.text)).toBe(liked[i].size);
      }
    }),
    { numRuns: 40 }
  );
}, 60_000);

test('Authors can always delete a comment, and what was reported is kept', async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.record({ isReported: fc.boolean(), isDeleted: fc.boolean() }), { maxLength: 5 }),
      async (comments) => {
        await app.reset();
        const korra = await app.createUser('korra');
        const asami = await app.createUser('asami');
        const { id: memeId } = await app.createMeme(asami.id);
        const left = [];
        for (const { isReported, isDeleted } of comments) {
          const body = { comment: 'Nice' };
          const { body: added } = await app.send('post', `/meme/comment/${memeId}`, {
            as: korra,
            body,
          });
          const { id: commentId } = added;
          if (isReported) {
            const report = { commentId, description: 'spam' };
            await app.send('post', '/user/report_comment', { as: asami, body: report });
          }
          const url = `/meme/delete/${commentId}`;
          expect((await app.send('delete', url, { as: asami })).status).toBe(404);
          if (isDeleted) {
            const { status, body } = await app.send('delete', url, { as: korra });
            expect([status, body]).toEqual([200, { id: commentId }]);
          } else left.unshift(commentId);
        }

        const { body } = await app.send('get', `/meme/${memeId}`);
        expect(body.comments.map(({ id }) => id)).toEqual(left);
        expect(await app.count('ReportComment')).toBe(
          comments.filter(({ isReported }) => isReported).length
        );
      }
    ),
    { numRuns: 30 }
  );
}, 60_000);
