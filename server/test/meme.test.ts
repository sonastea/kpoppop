import * as fc from 'fast-check';
import { User } from '@prisma/client';
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest';
import { createApp, type TestApp } from './app';

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

let korra: User;
let other: User;

beforeEach(async () => {
  korra = await app.createUser('korra');
  other = await app.createUser('other');
});

describe('Link previews', () => {
  const preview = (id: number | string) => app.send('get', `/meme/${id}/preview`);

  test('Have the title and picture of the post', async () => {
    const title = '"><script>alert(1)</script> & 🍭';
    const { id } = await app.createMeme(korra.id, { title });
    const { status, headers, text } = await preview(id);

    expect(status).toBe(200);
    expect(headers['content-type']).toBe('text/html; charset=utf-8');
    expect(text).toContain('<meta property="og:image" content="https://example.com/a.png" />');
    expect(text).toContain('content="Posted by korra"');
    expect(text).toContain(
      'og:title" content="&#34;&#62;&#60;script&#62;alert(1)&#60;/script&#62; &#38; 🍭"'
    );
    expect(text).not.toContain('<script');
  });

  test('Use the picture of the site for videos', async () => {
    const { id } = await app.createMeme(korra.id, { url: 'https://example.com/a.mp4' });
    expect((await preview(id)).text).toContain('content="https://kpoppop.com/images/preview.png"');
  });

  test('Use the picture of the site for posts without one', async () => {
    const { id } = await app.createMeme(korra.id, { url: null });
    expect((await preview(id)).text).toContain('content="https://kpoppop.com/images/preview.png"');
  });

  test("Don't show posts that people can't see", async () => {
    const hidden = await app.createMeme(korra.id, { active: false });
    const flagged = await app.createMeme(korra.id, { flagged: true });
    for (const { id } of [hidden, flagged, { id: 404 }])
      expect((await preview(id)).status).toBe(404);
    expect((await preview('nope')).status).toBe(400);
  });
});

describe('Loading posts', () => {
  const load = async (cursor: number) =>
    (await app.send('post', '/meme/posts', { body: { cursor } })).body.map(({ id }) => id);

  test('Goes from new to old without gaps or repeats', async () => {
    const ids: number[] = [];
    for (let i = 0; i < 20; i++) ids.unshift((await app.createMeme(korra.id)).id);

    const first = await load(0);
    const second = await load(first[first.length - 1]);
    expect([...first, ...second]).toEqual(ids);
    expect(await load(ids[ids.length - 1])).toEqual([]);
  });

  test('Counts the comments and likes of each post', async () => {
    const [quiet, popular] = [await app.createMeme(korra.id), await app.createMeme(korra.id)];
    const { id: memeId } = popular;
    const comment = { text: 'Nice', memeId, userId: other.id };
    await app.prisma.comment.createMany({
      data: [comment, comment, { ...comment, active: false }],
    });
    await app.send('put', `/meme/like/${memeId}`, { as: other });

    const { body } = await app.send('post', '/meme/posts', { body: { cursor: 0 } });
    expect(body.map(({ id, _count }) => [id, _count])).toEqual([
      [popular.id, { comments: 2, likes: 1 }],
      [quiet.id, { comments: 0, likes: 0 }],
    ]);
  });

  test('Skips hidden and flagged posts', async () => {
    const visible = await app.createMeme(korra.id);
    const hidden = await app.createMeme(korra.id, { active: false });
    const flagged = await app.createMeme(korra.id, { flagged: true });

    expect(await load(0)).toEqual([visible.id]);
    for (const { id } of [hidden, flagged])
      expect((await app.send('get', `/meme/${id}`)).body).toEqual({});
  });
});

test.each(['hidden', 'deleted'])(
  "Loading more posts doesn't skip any when the last one was %s in the meantime",
  async (change) => {
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push((await app.createMeme(korra.id)).id);
    const where = { id: ids[2] };
    if (change === 'hidden') await app.prisma.meme.update({ where, data: { active: false } });
    else await app.prisma.meme.delete({ where });

    const { body } = await app.send('post', '/meme/posts', { body: { cursor: ids[2] } });
    expect(body.map(({ id }) => id)).toEqual([ids[1], ids[0]]);
  }
);

describe('Popular posts', () => {
  test('Go from most to least liked, without hidden and flagged posts', async () => {
    const [one, two, none] = [
      await app.createMeme(korra.id),
      await app.createMeme(korra.id),
      await app.createMeme(korra.id),
    ];
    const hidden = await app.createMeme(korra.id, { active: false });
    const flagged = await app.createMeme(korra.id, { flagged: true });
    const like = (memeId: number, user: User) => ({ memeId, userId: user.id });
    await app.prisma.userMemeLike.createMany({
      data: [
        like(one.id, korra),
        ...[two, hidden, flagged].flatMap(({ id }) => [like(id, korra), like(id, other)]),
      ],
    });

    const { body } = await app.send('get', '/meme/popular');
    expect(body.map(({ id, likes }) => [id, likes])).toEqual([
      [two.id, 2],
      [one.id, 1],
    ]);
    expect(body.map(({ id }) => id)).not.toContain(none.id);
  });
});

test('The most liked posts are right after any mix of likes and moderation', async () => {
  const which = fc.nat({ max: 3 });
  const step = fc.oneof(
    fc.record({ type: fc.constantFrom('like', 'unlike'), which, user: which }),
    fc.record({ type: fc.constantFrom('toggle', 'delete'), which })
  );
  await fc.assert(
    fc.asyncProperty(fc.array(step, { maxLength: 25 }), async (steps) => {
      await app.reset();
      const users: User[] = [];
      for (const name of 'abcd') users.push(await app.createUser(name, { role: 'MODERATOR' }));
      const posts: number[] = [];
      for (const { id } of users) posts.push((await app.createMeme(id)).id);
      const liked = new Map(posts.map((id) => [id, new Set<number>()]));
      const hidden = new Set<number>();

      // At once, as far as they are about something else
      await Promise.all(
        posts.map(async (id, index) => {
          for (const step of steps.filter(({ which }) => which === index)) {
            const as = users['user' in step ? step.user : 0];
            if (step.type === 'like') {
              await app.send('put', `/meme/like/${id}`, { as });
              liked.get(id)?.add(as.id);
            } else if (step.type === 'unlike') {
              await app.send('delete', `/meme/like/${id}`, { as });
              liked.get(id)?.delete(as.id);
            } else if (step.type === 'toggle') {
              await app.send('put', `/meme/toggle/${id}`, { as });
              if (!hidden.delete(id)) hidden.add(id);
            } else {
              await app.prisma.userMemeLike.deleteMany({ where: { memeId: id } });
              await app.prisma.meme.delete({ where: { id } });
              liked.delete(id);
              return;
            }
          }
        })
      );

      const expected = [...liked]
        .map(([id, { size }]) => [id, size])
        .filter(([id, likes]) => likes > 0 && !hidden.has(id))
        .sort(([a, likesOfA], [b, likesOfB]) => likesOfB - likesOfA || b - a);
      const { body } = await app.send('get', '/meme/popular');
      expect(body.map(({ id, likes }) => [id, likes])).toEqual(expected);
    }),
    { numRuns: 40 }
  );
}, 60_000);

describe('Likes', () => {
  test('Can be added once and removed', async () => {
    const { id } = await app.createMeme(korra.id);
    const total = async () => Number((await app.send('get', `/meme/likes/${id}`)).text);

    const like = () => app.send('put', `/meme/like/${id}`, { as: other });
    expect((await like()).body).toEqual({ LikeMeme: true });
    await like();
    expect(await total()).toBe(1);

    const unlike = () => app.send('delete', `/meme/like/${id}`, { as: other });
    expect((await unlike()).body).toEqual({ UnlikeMeme: true });
    expect(await total()).toBe(0);
    expect((await unlike()).body.UnlikeMeme.error).toBeTruthy();
  });

  test('Say if you liked a post, however you log in', async () => {
    // So that the ids of posts and likes aren't the same
    await app.createMeme(korra.id);
    const { id } = await app.createMeme(korra.id);
    await app.prisma.discordUser.create({ data: { discordId: '80085', userId: other.id } });
    const liked = async (as?: { id?: number; discordId?: string }) => {
      const { status, text } = await app.send('get', `/meme/liked/${id}`, { as });
      return [status, text];
    };
    const likedByEach = async () => [
      await liked(),
      await liked({ id: korra.id }),
      await liked({ id: other.id }),
      await liked({ discordId: '80085' }),
    ];
    const no = [200, 'false'];
    const yes = [200, 'true'];

    expect(await likedByEach()).toEqual([no, no, no, no]);
    await app.send('put', `/meme/like/${id}`, { as: other });
    expect(await likedByEach()).toEqual([no, no, yes, yes]);
  });

  test('Are only shown as yours when they are', async () => {
    const { id } = await app.createMeme(korra.id);
    // The one who likes it also uses Discord
    await app.prisma.discordUser.create({ data: { discordId: '80085', userId: other.id } });
    await app.send('put', `/meme/like/${id}`, { as: other });

    for (const [as, liked] of [
      [undefined, 0],
      [korra, 0],
      [other, 1],
      [{ discordId: '80085' }, 1],
    ] as const) {
      const { body: post } = await app.send('get', `/meme/${id}`, { as });
      expect(post.likes).toHaveLength(liked);
      const { body: posts } = await app.send('post', '/meme/posts', { as, body: { cursor: 0 } });
      expect(posts[0].likes).toHaveLength(liked);
      expect(posts[0]._count.likes).toBe(1);
    }
  });
});

describe('Removing a post', () => {
  const isActive = async (id: number) =>
    (await app.prisma.meme.findUnique({ where: { id } })).active;

  test('Hides your own post', async () => {
    const { id } = await app.createMeme(korra.id);
    const { body } = await app.send('put', `/meme/remove/${id}`, { as: korra });

    expect(body).toEqual({ memeId: id, success: true });
    expect(await isActive(id)).toBe(false);
  });

  test("Doesn't work on someone else's post, however either of you logs in", async () => {
    await app.prisma.discordUser.create({ data: { discordId: '1', userId: korra.id } });
    await app.prisma.discordUser.create({ data: { discordId: '2', userId: other.id } });
    const { id } = await app.createMeme(korra.id);

    for (const as of [other, { discordId: '2' }]) {
      await app.send('put', `/meme/remove/${id}`, { as });
      expect(await isActive(id)).toBe(true);
    }
  });
});

describe('Comments', () => {
  const add = async (as: User, memeId: number, comment = 'Nice') =>
    (await app.send('post', `/meme/comment/${memeId}`, { as, body: { comment } })).body;

  test('Are listed on the post, newest first', async () => {
    const { id } = await app.createMeme(korra.id);
    await add(other, id, 'first');
    await add(korra, id, 'second');
    const { body } = await app.send('get', `/meme/${id}`);

    expect(body.comments.map(({ text }) => text)).toEqual(['second', 'first']);
    expect(body.comments[1].user).toMatchObject({ username: 'other' });
    expect(body._count.comments).toBe(2);
  });

  test('Come with the newest ones, and the others follow without gaps or repeats', async () => {
    const { id: memeId } = await app.createMeme(korra.id);
    const { id: another } = await app.createMeme(korra.id);
    // All at the same time, and some of them hidden or below another post
    await app.prisma.comment.createMany({
      data: Array.from({ length: 80 }, (_, i) => ({
        text: `${i}`,
        userId: other.id,
        memeId: i % 8 === 0 ? another : memeId,
        active: i % 8 !== 1,
        createdAt: new Date(0),
      })),
    });
    const expected = Array.from({ length: 80 }, (_, i) => i)
      .filter((i) => i % 8 > 1)
      .map(String)
      .reverse();

    const { body } = await app.send('get', `/meme/${memeId}`);
    expect(body.comments).toHaveLength(30);
    expect(body._count.comments).toBe(60);
    const url = `/meme/comment/${memeId}`;
    const last = body.comments[29].id;
    const before = async (id: number) =>
      (await app.send('get', `${url}?before=${id}`)).body.comments;
    const next = await before(last);
    expect([...body.comments, ...next].map(({ text }) => text)).toEqual(expected);
    expect(await before(next[29].id)).toEqual([]);

    // Somebody can delete the last one before the next ones are asked for
    await app.prisma.comment.delete({ where: { id: last } });
    expect(await before(last)).toEqual(next);
    expect((await app.send('get', url)).body.comments[0]).toEqual(body.comments[0]);
    for (const wrong of ['', '0', 'abc'])
      expect((await app.send('get', `${url}?before=${wrong}`)).status).toBe(400);
  });

  test("Can't be seen when the post can't", async () => {
    const { id } = await app.createMeme(korra.id);
    await add(other, id);
    await app.prisma.meme.update({ where: { id }, data: { active: false } });
    expect((await app.send('get', `/meme/comment/${id}`)).status).toBe(404);
  });

  test('Can only be edited and deleted by their author', async () => {
    const { id: memeId } = await app.createMeme(korra.id);
    const { id } = await add(korra, memeId);
    const edit = { comment: 'Edited' };

    await app.send('put', `/meme/edit/${id}`, { as: other, body: edit });
    await app.send('delete', `/meme/delete/${id}`, { as: other });
    expect(await app.prisma.comment.findUnique({ where: { id } })).toMatchObject({ text: 'Nice' });

    const { body } = await app.send('put', `/meme/edit/${id}`, { as: korra, body: edit });
    expect(body).toMatchObject({ id, text: 'Edited', edited: true });
    expect((await app.send('delete', `/meme/delete/${id}`, { as: korra })).body.id).toBeTruthy();
    expect(await app.prisma.comment.count()).toBe(0);
  });

  test("Aren't counted once a moderator removed them", async () => {
    const mod = await app.createUser('mod', { role: 'MODERATOR' });
    const { id: memeId } = await app.createMeme(korra.id);
    const { id } = await add(korra, memeId);
    const { body: removed } = await app.send('put', `/meme/delete/${id}`, { as: mod });
    expect(removed).toEqual({ id, active: false });

    const { body } = await app.send('get', `/meme/${memeId}`);
    expect(body.comments).toEqual([]);
    expect(body._count.comments).toBe(0);
  });
});

test('A post can be reported', async () => {
  const meme = await app.createMeme(korra.id);
  const body = { id: meme.id, description: 'spam' };
  const response = await app.send('post', '/meme/report', { as: other, body });

  expect(response.body.message).toBe('You successfully reported the meme.');
});

test.each([
  ['put', 'like/1'],
  ['delete', 'like/1'],
  ['post', 'comment/1'],
  ['put', 'edit/1'],
  ['delete', 'delete/1'],
  ['put', 'remove/1'],
  ['post', 'report'],
  ['put', 'toggle/1'],
  ['put', 'hide_meme'],
  ['put', 'show_meme'],
] as const)('%s /meme/%s needs you to be logged in', async (method, path) => {
  expect((await app.send(method, `/meme/${path}`, { body: {} })).status).toBe(403);
});

test.each(['ADMIN', 'MODERATOR'] as const)('%s can hide and restore posts', async (role) => {
  const mod = await app.createUser('mod', { role });
  const { id } = await app.createMeme(korra.id);
  const body = { memeId: String(id) };
  const hide = (as: User) => app.send('put', '/meme/hide_meme', { as, body });
  const show = (as: User) => app.send('put', '/meme/show_meme', { as, body });
  await app.send('put', `/meme/like/${id}`, { as: other });

  expect((await hide(other)).status).toBe(403);
  expect((await hide(mod)).body).toMatchObject({ id, active: false, flagged: true });
  expect((await app.send('get', `/meme/${id}`)).body).toEqual({});
  expect((await app.send('get', '/meme/popular')).body).toEqual([]);

  expect((await show(other)).status).toBe(403);
  expect((await show(mod)).body).toMatchObject({ id, active: true, flagged: false });
  expect((await app.send('get', `/meme/${id}`)).body).toMatchObject({ id });
  expect((await app.send('get', '/meme/popular')).body).toMatchObject([{ id, likes: 1 }]);
});

test('A meme that its author removed is never shown again, whatever moderators do', async () => {
  const step = fc.constantFrom('remove', 'hide', 'show', 'toggle');
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 8 }), async (steps) => {
      await app.reset();
      const korra = await app.createUser('korra');
      const moderator = await app.createUser('moderator', { role: 'MODERATOR' });
      const { id } = await app.createMeme(korra.id);
      let isRemoved = false;
      let state = { active: true, flagged: false };

      for (const step of steps) {
        const { status } = await {
          remove: () => app.send('put', `/meme/remove/${id}`, { as: korra }),
          hide: () => app.send('put', '/meme/hide_meme', { as: moderator, body: { memeId: id } }),
          show: () => app.send('put', '/meme/show_meme', { as: moderator, body: { memeId: id } }),
          toggle: () => app.send('put', `/meme/toggle/${id}`, { as: moderator }),
        }[step]();

        const isRefused = isRemoved && (step === 'show' || step === 'toggle');
        expect(status).toBe(!isRefused ? 200 : step === 'show' ? 409 : 404);
        if (step === 'remove') isRemoved = true;
        if (step === 'remove') state = { ...state, active: false };
        else if (step === 'hide') state = { active: false, flagged: true };
        else if (!isRefused)
          state =
            step === 'show'
              ? { active: true, flagged: false }
              : { ...state, active: !state.active };

        expect(await app.prisma.meme.findUnique({ where: { id } })).toMatchObject(state);
        const { body } = await app.send('get', `/meme/${id}`);
        expect(body.id).toBe(state.active && !state.flagged ? id : undefined);
        if (isRemoved) expect(body).toEqual({});
      }
    }),
    { numRuns: 60 }
  );
}, 60_000);
