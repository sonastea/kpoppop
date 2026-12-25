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

  test('List the latest messages of your own conversations', async () => {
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
    expect(messages.map(({ content }) => content)).toEqual(
      Array.from({ length: 30 }, (_, i) => `${i + 10}`)
    );
    expect(messages[29]).toEqual({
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

  test("Can't be seen when logged out or banned", async () => {
    expect(await count()).toMatchObject({ statusCode: 403 });
    expect(await recent()).toMatchObject({ statusCode: 403 });
    const banned = await app.createUser('banned', { status: 'BANNED' });
    expect(await recent(banned)).toMatchObject({ statusCode: 403 });
  });
});
