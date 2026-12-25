import * as bcrypt from 'bcrypt';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';

let app: TestApp;

beforeAll(async () => {
  app = await createApp();
});
beforeEach(() => app.reset());
afterAll(() => app.close());

describe('Registering', () => {
  const account = {
    username: 'korra',
    email: 'korra@example.com',
    password: 'password',
    recaptcha: 'solved',
  };

  test('Creates a user without sending back their password', async () => {
    const { status, body } = await app.send('post', '/user/register', { body: account });

    expect(status).toBe(201);
    expect(body).toMatchObject({ username: 'korra', role: 'USER' });
    expect(body).not.toHaveProperty('password');
    const { password } = await app.prisma.user.findUnique({ where: { username: 'korra' } });
    expect(bcrypt.compareSync('password', password)).toBe(true);
  });

  test('Needs a solved captcha', async () => {
    for (const recaptcha of [undefined, 'wrong']) {
      const body = { ...account, recaptcha };
      expect((await app.send('post', '/user/register', { body })).status).toBe(422);
    }
    expect(await app.prisma.user.count()).toBe(0);
  });

  test('Says when the username is taken', async () => {
    await app.createUser('korra');
    const body = { ...account, email: 'other@example.com' };
    const response = await app.send('post', '/user/register', { body });

    expect(response.body.errors.User).toBe('The username or email is already taken.');
  });

  test("Doesn't let you choose your role", async () => {
    const body = { ...account, role: 'ADMIN' };
    await app.send('post', '/user/register', { body });

    const user = await app.prisma.user.findUnique({ where: { username: 'korra' } });
    expect(user?.role ?? 'USER').toBe('USER');
  });
});

describe('Logging in', () => {
  beforeEach(async () => {
    await app.createUser('korra', { password: bcrypt.hashSync('password', 4) });
  });

  test('Works with the right password', async () => {
    const body = { username: 'korra', password: 'password' };
    const response = await app.send('post', '/user/login', { body });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ username: 'korra' });
    expect(response.body).not.toHaveProperty('password');
  });

  test.each([
    ['a wrong password', { username: 'korra', password: 'wrong' }],
    ['an unknown username', { username: 'nobody', password: 'password' }],
  ])('Fails with %s', async (_reason, body) => {
    expect((await app.send('post', '/user/login', { body })).status).toBe(401);
  });
});

describe('The session', () => {
  test('Is the logged in user', async () => {
    const korra = await app.createUser('korra');
    const { body } = await app.send('get', '/auth/session', { as: korra });

    expect(body).toMatchObject({ id: korra.id, username: 'korra' });
  });

  test('Is invalid when logged out', async () => {
    const { status, body } = await app.send('get', '/auth/session');

    expect(status).toBe(200);
    expect(body).toEqual({ message: 'Invalid session.' });
  });
});

describe('Being banned', () => {
  const banned = 'Your account has been banned.';
  const discord = { discordId: '80085' };

  beforeEach(async () => {
    const { id: userId } = await app.createUser('korra', {
      password: bcrypt.hashSync('password', 4),
      role: 'MODERATOR',
      status: 'BANNED',
    });
    await app.prisma.discordUser.create({ data: { ...discord, userId } });
  });

  test('Stops you from logging in, but only tells who knows the password', async () => {
    const login = (password: string) =>
      app.send('post', '/user/login', { body: { username: 'korra', password } });

    expect(await login('password')).toMatchObject({ status: 403, body: { message: banned } });
    expect((await login('wrong')).status).toBe(401);
  });

  test('Ends your sessions until you are unbanned', async () => {
    const korra = await app.prisma.user.findUnique({ where: { username: 'korra' } });

    for (const as of [korra, discord]) {
      const post = () => app.send('get', '/user/profile/settings', { as });
      expect(await post()).toMatchObject({ status: 403, body: { message: banned } });
      const { body } = await app.send('get', '/auth/session', { as });
      expect(body).toEqual({ message: 'Invalid session.', status: 'BANNED' });
      const moderate = { as, body: { username: 'korra' } };
      expect((await app.send('put', '/user/unban_user', moderate)).status).toBe(403);

      await app.prisma.user.update({ where: { id: korra.id }, data: { status: 'ACTIVE' } });
      expect((await post()).status).toBe(200);
      await app.prisma.user.update({ where: { id: korra.id }, data: { status: 'BANNED' } });
    }
  });

  test("Can't be avoided by registering again with the same Discord", async () => {
    const body = { username: 'korra2', email: 'korra2@example.com' };

    expect((await app.send('post', '/auth/discord/register', { as: discord, body })).status).toBe(
      403
    );
    expect(await app.prisma.user.count()).toBe(1);
  });
});

describe('Discord', () => {
  const discord = { discordId: '80085' };

  /** What Discord says about the person who logged in. */
  const mockDiscordUser = (user: { email: string; verified: boolean }) =>
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json(user));

  beforeEach(async () => {
    await app.prisma.discordUser.create({ data: { ...discord, accessToken: 'token' } });
  });

  test('Registering creates a linked account, without choosing your role', async () => {
    const body = { username: 'korra', email: 'korra@example.com', role: 'ADMIN' };
    await app.send('post', '/auth/discord/register', { as: discord, body });

    const user = await app.prisma.user.findUnique({
      where: { username: 'korra' },
      include: { discord: true },
    });
    expect(user).toMatchObject({ role: 'USER', discord });
  });

  test('Links to your account with the same email', async () => {
    await app.createUser('korra');
    mockDiscordUser({ email: 'korra@example.com', verified: true });
    const body = { username: 'korra' };
    const response = await app.send('put', '/auth/discord/link', { as: discord, body });

    expect(response.body).toEqual({ linked: true });
  });

  test.each([
    ['of someone else', { email: 'thief@example.com', verified: true }],
    ['when Discord has not verified your email', { email: 'korra@example.com', verified: false }],
  ])("Doesn't link to an account %s", async (_reason, discordUser) => {
    const korra = await app.createUser('korra');
    mockDiscordUser(discordUser);
    const body = { username: 'korra' };
    const response = await app.send('put', '/auth/discord/link', { as: discord, body });

    expect(response.body).toEqual({ linked: false });
    expect(await app.prisma.discordUser.findFirst({ where: { userId: korra.id } })).toBeNull();
  });
});
