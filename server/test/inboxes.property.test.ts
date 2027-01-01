import { Logger } from '@nestjs/common';
import * as fc from 'fast-check';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

/** Redis, with only what popsocket has in there. */
const stored = new Map<string, unknown>();
const del = vi.fn(async (...keys: string[]) => keys.filter((key) => stored.delete(key)).length);
let app: TestApp;

beforeAll(async () => {
  const redis = { on: vi.fn(), disconnect: vi.fn(), del };
  app = await createApp({ redis: redis as any });
});
beforeEach(() => app.reset());
afterAll(() => app.close());

/** Without the cache. It has the same as the one of the chat server, only with fewer messages. */
const inboxOf = async (id: number) =>
  (await app.send('get', '/user/messages/recent', { as: { id } })).body;

// What popsocket does, see `convosInCache` and `cacheConvosScript` there
const inboxKey = (id: number) => `convos:${id}`;
const leaseKey = (id: number) => `lease:{convos:${id}}`;
let leases = 0;
const startLoading = async (id: number) => {
  if (stored.has(inboxKey(id))) return () => {};
  const lease = ++leases;
  stored.set(leaseKey(id), lease);
  const inbox = await inboxOf(id);
  return () => {
    if (stored.get(leaseKey(id)) !== lease) return;
    stored.delete(leaseKey(id));
    stored.set(inboxKey(id), inbox);
  };
};

/** The first three have conversations with each other, and the last one only with the third. */
const setUp = async () => {
  await app.reset();
  stored.clear();
  const ids: number[] = [];
  for (const name of ['korra', 'asami', 'bolin', 'mako']) ids.push((await app.createUser(name)).id);
  const [korra, asami, bolin, mako] = ids;
  for (const members of [[korra, asami], [asami, bolin], [bolin, korra], [bolin, mako], [korra]]) {
    const { convid } = await app.prisma.conversation.create({
      data: { users: { connect: members.map((id) => ({ id })) } },
    });
    const [userId, recipientId = userId] = members;
    const fromSelf = userId === recipientId;
    await app.prisma.message.create({
      data: { convId: convid, userId, recipientId, fromSelf, content: 'hi', read: true },
    });
  }
  return ids;
};

const user = fc.nat({ max: 3 });
const change = fc.oneof(
  fc.record({ type: fc.constant('seen' as const), user, showSeen: fc.boolean() }),
  fc.record({
    type: fc.constant('name' as const),
    user,
    displayname: fc.constantFrom('', 'Avatar', 'The Boss'),
  })
);
type Change = typeof change extends fc.Arbitrary<infer T> ? T : never;
const apply = async (ids: number[], action: Change) => {
  const as = { id: ids[action.user] };
  const response =
    action.type === 'seen'
      ? await app.send('put', '/user/show_seen', { as, body: { showSeen: action.showSeen } })
      : await app
          .send('post', '/user/update_profile', { as })
          .field('displayname', action.displayname);
  expect(response.status).toBe(200);
};

test('The chat server never keeps an inbox from before a change', async () => {
  const load = fc.record({ type: fc.constantFrom('load' as const, 'finish' as const), user });
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.oneof(change, load), { minLength: 1, maxLength: 8 }),
      async (actions) => {
        const ids = await setUp();
        const loading = new Map<number, () => void>();
        // Everybody has theirs open
        for (const id of ids) (await startLoading(id))();

        for (const action of actions) {
          if (action.type === 'load')
            loading.set(action.user, await startLoading(ids[action.user]));
          else if (action.type === 'finish') loading.get(action.user)?.();
          else await apply(ids, action);

          for (const id of ids)
            if (stored.has(inboxKey(id)))
              expect(stored.get(inboxKey(id))).toEqual(await inboxOf(id));
        }
      }
    ),
    {
      numRuns: 15,
      examples: [
        [[{ type: 'seen', user: 1, showSeen: false }]],
        [[{ type: 'name', user: 0, displayname: 'Avatar' }]],
        // One that is being read while it changes
        [
          [
            { type: 'seen', user: 2, showSeen: true },
            { type: 'load', user: 0 },
            { type: 'seen', user: 1, showSeen: false },
            { type: 'finish', user: 0 },
          ],
        ],
      ],
    }
  );
}, 30_000);

test('Only those who have a conversation with them load theirs again', async () => {
  const ids = await setUp();
  for (const id of ids) (await startLoading(id))();
  await apply(ids, { type: 'seen', user: 0, showSeen: false });
  expect([...stored.keys()]).toEqual([inboxKey(ids[3])]);
});

test('Changes are saved when the inboxes can’t be cleared', async () => {
  const report = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
  await fc.assert(
    fc.asyncProperty(change, async (action) => {
      const ids = await setUp();
      report.mockClear();
      del.mockRejectedValueOnce(new Error('Connection is closed.'));
      await apply(ids, action);

      const saved = await app.prisma.user.findUnique({ where: { id: ids[action.user] } });
      if (action.type === 'seen') expect(saved?.showSeen).toBe(action.showSeen);
      else expect(saved?.displayname).toBe(action.displayname || null);
      expect(report).toHaveBeenCalledOnce();
    }),
    { numRuns: 10 }
  );
});
