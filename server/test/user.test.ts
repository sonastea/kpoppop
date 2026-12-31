import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createApp, type TestApp } from './app';

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

describe('Profiles', () => {
  test('Show public details only', async () => {
    await app.createUser('korra', { password: 'hash' });
    const { body } = await app.send('get', '/user/korra');

    expect(body).toMatchObject({ username: 'korra', _count: { memes: 0, likedMemes: 0 } });
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('password');
  });

  test('Only list posts that everyone can see', async () => {
    const korra = await app.createUser('korra');
    const visible = await app.createMeme(korra.id);
    await app.createMeme(korra.id, { flagged: true });
    await app.createMeme(korra.id, { active: false });
    const { body } = await app.send('get', '/user/korra');

    expect(body.memes.map(({ id }) => id)).toEqual([visible.id]);
  });

  test('Count the posts and likes of this user only', async () => {
    const korra = await app.createUser('korra');
    const other = await app.createUser('other');
    const mine = [await app.createMeme(korra.id), await app.createMeme(korra.id)];
    const theirs = await app.createMeme(other.id);
    for (const { id } of [...mine, theirs])
      await app.send('put', `/meme/like/${id}`, { as: other });
    await app.send('put', `/meme/like/${theirs.id}`, { as: korra });

    const counts = async (name: string) => (await app.send('get', `/user/${name}`)).body._count;
    expect(await counts('korra')).toEqual({ memes: 2, likedMemes: 1 });
    expect(await counts('other')).toEqual({ memes: 1, likedMemes: 3 });

    const { memes } = (await app.send('get', '/user/other')).body;
    expect(memes[0]._count).toEqual({ comments: 0, likes: 2 });
  });

  test('Come with the newest posts, and have the others for whoever scrolls down', async () => {
    const korra = await app.createUser('korra');
    const other = await app.createUser('other');
    const post = { title: 'Meme', url: 'a.png', resource: 'URL' as const, authorId: korra.id };
    const hidden = { ...post, active: false };
    await app.prisma.meme.createMany({
      data: Array.from({ length: 60 }, (_, i) =>
        i % 10 === 0 ? hidden : i % 10 === 1 ? { ...post, authorId: other.id } : post
      ),
    });
    const visible = await app.prisma.meme.findMany({
      where: { authorId: korra.id, active: true },
      orderBy: { id: 'desc' },
    });
    await app.send('put', `/meme/like/${visible[47].id}`, { as: other });

    const { body } = await app.send('get', '/user/korra');
    expect(body.memes).toHaveLength(24);
    expect(body._count.memes).toBe(48);
    const before = async (id: number) =>
      (await app.send('get', `/user/id-${korra.id}/memes?before=${id}`)).body;
    const next = await before(body.memes[23].id);
    expect([...body.memes, ...next].map(({ id }) => id)).toEqual(visible.map(({ id }) => id));
    expect(Object.keys(next[0])).toEqual(Object.keys(body.memes[0]));
    expect(next[23]._count).toEqual({ comments: 0, likes: 1 });
    expect(await before(next[23].id)).toEqual([]);
    for (const query of ['', '?before=', '?before=0', '?before=abc'])
      expect((await app.send('get', `/user/id-${korra.id}/memes${query}`)).status).toBe(400);
  });

  test.each(['exists', 'id'])('Look up who to message with %s', async (by) => {
    const { id } = await app.createUser('korra', { password: 'hash', displayname: 'Korra' });
    const lookup = async (value: string | number) =>
      (await app.send('get', `/user/${by}-${value}`)).body;

    expect(await lookup(by === 'id' ? id : 'korra')).toEqual({
      id,
      username: 'korra',
      displayname: 'Korra',
      photo: null,
      status: 'ACTIVE',
    });
    expect(await lookup(404)).toEqual({ errors: { User: 'This user doesn’t exist' } });
  });

  test("Say when the user doesn't exist", async () => {
    const { body } = await app.send('get', '/user/nobody');

    expect(body.errors.User).toBe('This user doesn’t exist');
  });

  test('Update the display name, and clear it when empty', async () => {
    const korra = await app.createUser('korra');
    const update = (displayname: string) =>
      app.send('post', '/user/update_profile', { as: korra, body: { displayname } });

    expect((await update('Korra')).body.displayname).toBe('Korra');
    expect((await update('')).body.displayname).toBeNull();
  });

  test('Only update what a profile consists of', async () => {
    const korra = await app.createUser('korra', { password: 'hash' });
    const body = { displayname: 'K', role: 'ADMIN', password: 'x', email: 'x@example.com' };
    await app.send('post', '/user/update_profile', { as: korra, body });

    const user = await app.prisma.user.findUnique({ where: { id: korra.id } });
    expect(user).toMatchObject({ role: 'USER', password: 'hash', email: korra.email });
  });

  test("Can't be updated when logged out", async () => {
    const body = { displayname: 'K' };
    expect((await app.send('post', '/user/update_profile', { body })).status).toBe(403);
  });
});

describe('Social links', () => {
  const link = { title: 'X', url: 'https://x.com/korra' };

  test('Can be added and deleted', async () => {
    const korra = await app.createUser('korra');
    const { body: added } = await app.send('put', '/user/add_social', { as: korra, body: link });
    expect(added).toMatchObject(link);

    const body = { uuid: added.uuid };
    const deleted = await app.send('delete', '/user/delete_social', { as: korra, body });
    expect(deleted.body).toEqual({ success: true });
    expect(await app.prisma.socialMedia.count()).toBe(0);
  });

  test.each(['javascript:alert(1)//https://x.com', 'x.com', undefined])(
    "Can't be %s",
    async (url) => {
      const korra = await app.createUser('korra');
      const body = { title: 'X', url };

      expect((await app.send('put', '/user/add_social', { as: korra, body })).status).toBe(400);
      expect(await app.prisma.socialMedia.count()).toBe(0);
    }
  );

  test("Can't be deleted by someone else", async () => {
    const korra = await app.createUser('korra');
    const other = await app.createUser('other');
    const { uuid } = await app.prisma.socialMedia.create({ data: { ...link, userId: korra.id } });
    const { body } = await app.send('delete', '/user/delete_social', { as: other, body: { uuid } });

    expect(body).toEqual({ success: false });
    expect(await app.prisma.socialMedia.count()).toBe(1);
  });
});

test('A user can be reported', async () => {
  const korra = await app.createUser('korra');
  const other = await app.createUser('other');
  const body = { user: { id: korra.id, username: 'korra' }, description: 'spam' };
  const response = await app.send('post', '/user/report', { as: other, body });

  expect(response.body.message).toBe('You successfully reported korra.');
  expect(await app.prisma.reportUser.findFirst()).toMatchObject({
    userId: korra.id,
    reporterId: other.id,
  });
});

describe('Moderating users', () => {
  const statusOf = async (id: number) =>
    (await app.prisma.user.findUnique({ where: { id } })).status;

  test.each(['username', 'userId'])('Ban and unban by %s', async (by) => {
    const mod = await app.createUser('mod', { role: 'MODERATOR' });
    const korra = await app.createUser('korra', { displayname: 'Twin' });
    const twin = await app.createUser('twin', { displayname: 'Twin' });
    const body = by === 'username' ? { username: 'korra' } : { userId: korra.id };

    await app.send('put', '/user/ban_user', { as: mod, body });
    expect(await statusOf(korra.id)).toBe('BANNED');
    expect(await statusOf(twin.id)).toBe('ACTIVE');

    await app.send('put', '/user/unban_user', { as: mod, body });
    expect(await statusOf(korra.id)).toBe('ACTIVE');
  });

  test("Say when the user to ban doesn't exist", async () => {
    const mod = await app.createUser('mod', { role: 'MODERATOR' });
    const body = { username: 'nobody' };
    const response = await app.send('put', '/user/ban_user', { as: mod, body });

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('User not found.');
  });

  test("Admins can't be banned", async () => {
    const mod = await app.createUser('mod', { role: 'MODERATOR' });
    const admin = await app.createUser('admin', { role: 'ADMIN' });
    const body = { username: 'admin' };

    expect((await app.send('put', '/user/ban_user', { as: mod, body })).status).toBe(403);
    expect(await statusOf(admin.id)).toBe('ACTIVE');
  });

  test('Admins can make someone a moderator and undo it', async () => {
    const admin = await app.createUser('admin', { role: 'ADMIN' });
    const korra = await app.createUser('korra');
    const role = async () => (await app.prisma.user.findUnique({ where: { id: korra.id } })).role;

    await app.send('put', '/user/mod_user', { as: admin, body: { username: 'korra' } });
    expect(await role()).toBe('MODERATOR');
    await app.send('put', '/user/unmod_user', { as: admin, body: { userId: korra.id } });
    expect(await role()).toBe('USER');
  });

  test.each([
    ['ban_user', 'USER'],
    ['unban_user', 'USER'],
    ['mod_user', 'MODERATOR'],
    ['unmod_user', 'MODERATOR'],
  ] as const)('%s is not allowed for a %s', async (action, role) => {
    const viewer = await app.createUser('viewer', { role });
    await app.createUser('korra');
    const body = { username: 'korra' };

    expect((await app.send('put', `/user/${action}`, { as: viewer, body })).status).toBe(403);
    expect((await app.send('put', `/user/${action}`, { body })).status).toBe(403);
  });
});

describe('Messages', () => {
  const count = async (as?: { id?: number; discordId?: string }) =>
    (await app.send('get', '/user/messages/unread', { as })).body;
  const recent = async (as?: { id?: number; discordId?: string }) =>
    (await app.send('get', '/user/messages/recent', { as })).body;

  const setUp = async () => {
    const [korra, asami, bolin] = [
      await app.createUser('korra'),
      await app.createUser('asami', { discord: { create: { discordId: 'd1' } } }),
      await app.createUser('bolin'),
    ];
    const talk = (a: number, b: number) =>
      app.prisma.conversation.create({ data: { users: { connect: [{ id: a }, { id: b }] } } });
    const say = (convId: string, userId: number, recipientId: number, data = {}) =>
      app.prisma.message.create({ data: { convId, userId, recipientId, content: 'hi', ...data } });
    return { korra, asami, bolin, talk, say };
  };

  test('Count what others sent and was not read, in every conversation', async () => {
    const { korra, asami, bolin, talk, say } = await setUp();
    const { convid: first } = await talk(korra.id, asami.id);
    const { convid: second } = await talk(korra.id, bolin.id);
    await say(first, asami.id, korra.id);
    await say(first, asami.id, korra.id, { read: true });
    await say(second, bolin.id, korra.id);
    await say(second, korra.id, bolin.id);
    // A note to yourself
    const { convid: own } = await app.prisma.conversation.create({
      data: { users: { connect: { id: korra.id } } },
    });
    await say(own, korra.id, korra.id, { fromSelf: true });

    expect(await count(korra)).toEqual({ count: 2 });
    expect(await count(bolin)).toEqual({ count: 1 });

    // What the chat server does when a conversation is opened
    await app.prisma.message.updateMany({
      where: { convId: first, recipientId: korra.id, userId: asami.id },
      data: { read: true },
    });
    expect(await count(korra)).toEqual({ count: 1 });
  });

  test('Also works for a session of Discord', async () => {
    const { korra, asami, talk, say } = await setUp();
    const { convid } = await talk(korra.id, asami.id);
    await say(convid, korra.id, asami.id);

    expect(await count({ discordId: 'd1' })).toEqual({ count: 1 });
    // Somebody who hasn't finished registering
    expect(await count({ discordId: 'nobody' })).toEqual({ count: 0 });
  });

  test('List your own conversations with their latest message', async () => {
    const { korra, asami, bolin, talk, say } = await setUp();
    const { convid } = await talk(korra.id, asami.id);
    const { convid: other } = await talk(asami.id, bolin.id);
    await talk(korra.id, bolin.id);
    await say(other, asami.id, bolin.id, { content: 'secret' });
    for (let i = 0; i < 40; i++) {
      const createdAt = new Date(Date.UTC(2026, 0, 1, 0, i));
      await say(convid, asami.id, korra.id, { content: `${i}`, createdAt, read: i < 5 });
    }

    const conversations = await recent(korra);
    expect(conversations).toMatchObject([
      { id: asami.id, convid, username: 'asami', status: 'ACTIVE', unread: 35 },
    ]);
    const { messages } = conversations[0];
    expect(messages).toHaveLength(1);
    expect(messages[0]).toEqual({
      id: expect.any(Number),
      convid,
      to: korra.id,
      from: asami.id,
      content: '39',
      createdAt: '2026-01-01T00:39:00.000Z',
      fromSelf: false,
      read: false,
    });

    // From the other side, with a session of Discord
    expect((await recent({ discordId: 'd1' })).map(({ id, unread }) => [id, unread])).toEqual(
      expect.arrayContaining([
        [korra.id, 0],
        [bolin.id, 0],
      ])
    );
    expect(await recent({ discordId: 'nobody' })).toEqual([]);
  });

  test('List notes to yourself', async () => {
    const korra = await app.createUser('korra');
    const { convid } = await app.prisma.conversation.create({
      data: { users: { connect: { id: korra.id } } },
    });
    const note = { convId: convid, userId: korra.id, recipientId: korra.id, fromSelf: true };
    await app.prisma.message.create({ data: { ...note, content: 'note' } });

    expect(await recent(korra)).toMatchObject([{ id: korra.id, convid, unread: 0 }]);
  });

  describe('Seen', () => {
    const show = (showSeen: unknown, as?: { id?: number; discordId?: string }) =>
      app.send('put', '/user/show_seen', { as, body: { showSeen } });

    const setUpSeen = async () => {
      const { korra, asami, talk, say } = await setUp();
      const { convid } = await talk(korra.id, asami.id);
      for (let i = 0; i < 3; i++) await say(convid, korra.id, asami.id, { read: i < 2 });
      const last = await say(convid, korra.id, asami.id);

      /** Which messages have been read, according to what this user gets. */
      const seenBy = async (as: { id?: number; discordId?: string }) => {
        const { body } = await app.send(
          'get',
          `/user/messages/${convid}?before=${Number(last.id)}`,
          { as }
        );
        // Both of these have to agree
        for (const message of body) {
          const others = { convId: convid, id: { gt: message.id } };
          await app.prisma.message.updateMany({ where: others, data: { convId: null } });
          expect((await recent(as))[0].messages).toEqual([message]);
          const all = { convId: null };
          await app.prisma.message.updateMany({ where: all, data: { convId: convid } });
        }
        return body.map(({ read }) => read);
      };
      return { korra, asami, seenBy };
    };

    test('Show it by default', async () => {
      const { korra, seenBy } = await setUpSeen();
      expect(await seenBy(korra)).toEqual([true, true, false]);
      const settings = await app.send('get', '/user/profile/settings', { as: korra });
      expect(settings.body.showSeen).toBe(true);
    });

    test.each([
      ['the reader', { discordId: 'd1' }],
      ['the sender', { id: 1 }],
    ])('Hide it when %s turned it off, until it is turned on again', async (_, as) => {
      const { korra, seenBy } = await setUpSeen();
      expect((await show(false, as)).body).toEqual({ success: true });
      const settings = await app.send('get', '/user/profile/settings', { as });
      expect(settings.body.showSeen).toBe(false);
      expect(await seenBy(korra)).toEqual([false, false, false]);
      // Reading them still counts
      expect(await count({ discordId: 'd1' })).toEqual({ count: 2 });

      await show(true, as);
      expect(await seenBy(korra)).toEqual([true, true, false]);
    });

    test('Only change your own, and only to yes or no', async () => {
      const { korra, asami } = await setUpSeen();
      expect((await show(false)).status).toBe(403);
      expect((await show(undefined, korra)).status).toBe(400);
      expect((await show('maybe', korra)).status).toBe(400);
      await show(false, korra);
      const users = await app.prisma.user.findMany({ orderBy: { id: 'asc' } });
      expect(users.map(({ id, showSeen }) => [id, showSeen])).toEqual([
        [korra.id, false],
        [asami.id, true],
        [asami.id + 1, true],
      ]);
    });

    test('Nobody else can find out that it is off', async () => {
      const { korra, asami } = await setUpSeen();
      await show(false, asami);
      const [conversation] = await recent(korra);
      expect(conversation).not.toHaveProperty('showSeen');
      for (const url of ['/user/asami', '/user/exists-asami', `/user/id-${asami.id}`])
        expect((await app.send('get', url, { as: korra })).body).not.toHaveProperty('showSeen');
    });
  });

  describe('Older ones', () => {
    const older = (convid: string, before: unknown, as?: { id?: number; discordId?: string }) =>
      app.send('get', `/user/messages/${convid}?before=${before}`, { as });

    /** A conversation with this many messages, a few of them at a time in the same second. */
    const setUpHistory = async (length: number, sameTime = 1) => {
      const { korra, asami, bolin, talk } = await setUp();
      const { convid } = await talk(korra.id, asami.id);
      await app.prisma.message.createMany({
        data: Array.from({ length }, (_, i) => ({
          convId: convid,
          userId: asami.id,
          recipientId: korra.id,
          content: `${i}`,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, Math.floor(i / sameTime))),
        })),
      });
      const messages = await app.prisma.message.findMany({
        where: { convId: convid },
        orderBy: { id: 'asc' },
      });
      return { korra, asami, bolin, talk, convid, ids: messages.map(({ id }) => Number(id)) };
    };

    test.each([
      ['at different times', 1],
      ['at the same time', 130],
      ['of which some are at the same time', 40],
    ])('Page through all messages %s', async (_, sameTime) => {
      const { korra, convid, ids } = await setUpHistory(130, sameTime);
      const { messages } = (await recent(korra))[0];
      expect(messages.map(({ id }) => id)).toEqual(ids.slice(-1));

      const seen = messages.map(({ id }) => id);
      const sizes = [];
      do {
        const { status, body } = await older(convid, seen[0], korra);
        expect(status).toBe(200);
        sizes.push(body.length);
        seen.unshift(...body.map(({ id }) => id));
      } while (sizes[sizes.length - 1] === 50);

      expect(sizes).toEqual([50, 50, 29]);
      expect(seen).toEqual(ids);
    });

    test('Has fewer on the last page, which look like the latest ones', async () => {
      const { korra, asami, convid, ids } = await setUpHistory(60);
      const { body } = await older(convid, ids[8], korra);

      expect(body.map(({ content }) => content)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
      expect(body[7]).toEqual({
        id: ids[7],
        convid,
        to: korra.id,
        from: asami.id,
        content: '7',
        createdAt: '2026-01-01T00:00:07.000Z',
        fromSelf: false,
        read: false,
      });
      expect(Object.keys(body[7])).toEqual(Object.keys((await recent(korra))[0].messages[0]));
    });

    test('Order by time first, also when the ids are in another order', async () => {
      const { korra, asami, convid, ids } = await setUpHistory(3);
      const { id } = await app.prisma.message.create({
        data: {
          convId: convid,
          userId: asami.id,
          recipientId: korra.id,
          content: 'late',
          createdAt: new Date(Date.UTC(2025, 0, 1)),
        },
      });
      const { body } = await older(convid, ids[1], korra);
      expect(body.map(({ id }) => id)).toEqual([Number(id), ids[0]]);
    });

    test('Also work for a session of Discord', async () => {
      const { convid, ids } = await setUpHistory(3);

      const { status, body } = await older(convid, ids[2], { discordId: 'd1' });
      expect(status).toBe(200);
      expect(body.map(({ id }) => id)).toEqual(ids.slice(0, 2));
      expect((await older(convid, ids[2], { discordId: 'nobody' })).status).toBe(404);
    });

    test("Can't be seen by others, who can't find out that it exists either", async () => {
      const { bolin, convid, ids } = await setUpHistory(3);
      const outsider = await older(convid, ids[2], bolin);
      const missing = await older('00000000-0000-4000-8000-000000000000', ids[2], bolin);

      expect(outsider.status).toBe(404);
      expect(missing.status).toBe(404);
      expect(outsider.body).toEqual(missing.body);
    });

    test('Say so when the message is not in that conversation', async () => {
      const { korra, bolin, talk, convid, ids } = await setUpHistory(3);
      const { convid: other } = await talk(korra.id, bolin.id);
      expect((await older(other, ids[2], korra)).status).toBe(404);
      expect((await older(convid, 999999, korra)).status).toBe(404);
    });

    test('Need a valid conversation and message', async () => {
      const { korra, convid, ids } = await setUpHistory(3);
      for (const before of ['', '0', '-1', '1.5', 'abc', '9'.repeat(30), `1&before=2`])
        expect((await older(convid, before, korra)).status, before).toBe(400);
      expect((await app.send('get', `/user/messages/${convid}`, { as: korra })).status).toBe(400);
      expect((await older('not-a-uuid', ids[2], korra)).status).toBe(400);
    });

    test("Can't be seen when logged out or banned", async () => {
      const { korra, convid, ids } = await setUpHistory(3);
      expect((await older(convid, ids[2])).status).toBe(403);
      await app.prisma.user.update({ where: { id: korra.id }, data: { status: 'BANNED' } });
      expect((await older(convid, ids[2], korra)).status).toBe(403);
    });
  });

  test("Can't be seen when logged out or banned", async () => {
    expect(await count()).toMatchObject({ statusCode: 403 });
    expect(await recent()).toMatchObject({ statusCode: 403 });
    const banned = await app.createUser('banned', { status: 'BANNED' });
    expect(await recent(banned)).toMatchObject({ statusCode: 403 });
  });
});
