import * as bcrypt from 'bcrypt';
import { UnauthorizedException } from '@nestjs/common';
import * as fc from 'fast-check';
import { DiscordGuard } from 'src/auth/guards/discord.guard';
import { LocalSerializer } from 'src/auth/serializers/local.serializer';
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

  test('Fails when they are not text', async () => {
    const body = { username: { contains: 'k' }, password: ['password'] };
    expect((await app.send('post', '/user/login', { body })).status).toBe(401);
  });
});

describe('Guessing a password', () => {
  // The count is kept between tests, so every test has its own account
  const login = (username: string, password: string, recaptcha?: string) =>
    app.send('post', '/user/login', { body: { username, password, recaptcha } });

  const guess = async (username: string, times: number) => {
    const responses = [];
    for (let i = 0; i < times; i++) responses.push(await login(username, 'wrong'));
    return responses;
  };

  const createAccount = (username: string) =>
    app.createUser(username, { password: bcrypt.hashSync('password', 4) });

  test('Needs a captcha after five times, and says so on the fifth', async () => {
    await createAccount('asami');
    const responses = await guess('asami', 6);

    expect(responses.map(({ status }) => status)).toEqual([401, 401, 401, 401, 401, 422]);
    expect(responses.map(({ body }) => body.captcha)).toEqual([
      ...Array(4).fill(false),
      true,
      true,
    ]);
  });

  test("Doesn't tell if the password is right without a solved captcha", async () => {
    await createAccount('bolin');
    await guess('bolin', 5);

    expect((await login('bolin', 'password')).status).toBe(422);
    expect((await login('bolin', 'password', 'wrong')).status).toBe(422);
    expect((await login('bolin', 'wrong', 'solved')).body).toMatchObject({ captcha: true });
  });

  test('Never locks out the owner, and starts over when they log in', async () => {
    await createAccount('mako');
    await guess('mako', 20);

    expect((await login('mako', 'password', 'solved')).status).toBe(201);
    expect((await login('mako', 'wrong')).body.captcha).toBe(false);
    expect((await login('mako', 'password')).status).toBe(201);
  });

  test('Is counted per account', async () => {
    await createAccount('tenzin');
    await guess('jinora', 6);

    expect((await login('tenzin', 'password')).status).toBe(201);
  });

  test('Is the same for usernames that do not exist', async () => {
    const statuses = (await guess('ghost', 6)).map(({ status }) => status);
    expect(statuses).toEqual([401, 401, 401, 401, 401, 422]);
  });

  test('Is counted when it is all at once', async () => {
    await createAccount('lin');
    const responses = await Promise.all(Array.from({ length: 20 }, () => login('lin', 'wrong')));

    expect(responses.filter(({ status }) => status === 401)).toHaveLength(5);
  });

  test('Is counted when the username is in the URL', async () => {
    await createAccount('suyin');
    await guess('suyin', 5);
    const { status } = await app.send('post', '/user/login?username=suyin&password=password');

    expect(status).toBe(422);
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
    vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async () => Response.json({ id: discord.discordId, ...user }));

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
    await app.createUser('korra', { password: null });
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

  test('Never takes Discord away from an account that has it', async () => {
    const korra = await app.createUser('korra');
    const asami = await app.createUser('asami');
    await app.prisma.discordUser.update({ where: discord, data: { userId: asami.id } });
    mockDiscordUser({ email: 'korra@example.com', verified: true });
    const body = { username: 'korra', reset: true };
    const link = () => app.send('put', '/auth/discord/link', { as: discord, body });
    expect((await link()).body).toEqual({ linked: false });

    // Or an account away from its Discord
    await app.prisma.discordUser.update({ where: discord, data: { userId: null } });
    await app.prisma.discordUser.create({ data: { discordId: 'other', userId: korra.id } });
    expect((await link()).body).toEqual({ linked: false });
    const { body: linked } = await app.send('get', '/auth/discord/linked', { as: discord });
    expect(linked).toMatchObject({ isEmailTaken: true });
    // They would think that they're logged in
    expect(linked).not.toHaveProperty('linked');
    expect(linked).not.toHaveProperty('existing');
    expect(
      await app.prisma.discordUser.findUnique({ where: { discordId: 'other' } })
    ).toMatchObject({ userId: korra.id });
  });

  test('Ends sessions of a password that the account does not have anymore', async () => {
    const korra = await app.createUser('korra');
    const settings = () => app.send('get', '/user/profile/settings', { as: korra });
    const session = () => app.send('get', '/auth/session', { as: korra });
    expect([(await settings()).status, (await session()).body.username]).toEqual([200, 'korra']);

    await app.prisma.user.update({ where: { id: korra.id }, data: { password: null } });
    expect((await settings()).status).toBe(403);
    expect((await session()).body).toEqual({ message: 'Invalid session.' });
  });

  test('Needs a session of Discord, and access to it', async () => {
    const korra = await app.createUser('korra');
    const linked = (as: { id?: number; discordId?: string }) =>
      app.send('get', '/auth/discord/linked', { as });
    expect((await linked(korra)).status).toBe(403);
    expect((await linked({ discordId: 'nobody' })).status).toBe(403);

    const respond = (status: number) =>
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ message: '' }, { status }));
    respond(401);
    expect((await linked(discord)).status).toBe(403);
    respond(500);
    expect((await linked(discord)).status).toBe(503);
  });

  test('Registering again leaves the account as it is', async () => {
    const register = (username: string) => {
      const body = { username, email: `${username}@example.com` };
      return app.send('post', '/auth/discord/register', { as: discord, body });
    };
    expect((await register('korra')).status).toBe(201);
    expect((await register('asami')).status).toBe(404);
    expect(await app.prisma.user.count()).toBe(1);
  });

  test('Is never mistaken for the user with the same id', async () => {
    const serializer = new LocalSerializer(null, null);
    await fc.assert(
      fc.property(
        fc.integer({ min: 1 }),
        fc.option(fc.string({ minLength: 1 })),
        (id, discordId) => {
          const done = vi.fn();
          serializer.serializeUser({ id, discordId }, done);
          expect(done.mock.calls).toEqual([[null, discordId ? { discordId } : { id }]]);
        }
      )
    );
  });

  test('Only errors that are not up to the visitor are errors of the server', () => {
    const guard = new DiscordGuard();
    const handle = (error: Error) => () => guard.handleRequest(error, false, undefined, null);
    const invalidGrant = Object.assign(new Error(), { name: 'TokenError', code: 'invalid_grant' });
    const invalidClient = Object.assign(new Error('Wrong'), { code: 'invalid_client' });
    const denied = Object.assign(new Error(), { name: 'AuthorizationError' });

    expect(handle(invalidGrant)).toThrow(UnauthorizedException);
    expect(handle(denied)).toThrow(UnauthorizedException);
    expect(handle(invalidClient)).toThrow(invalidClient);
  });
});
