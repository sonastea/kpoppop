import { Logger } from '@nestjs/common';
import * as fc from 'fast-check';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { createApp, type TestApp } from './app';
import { badReply, createOutside, json, type Reply, within } from './outside';

let app: TestApp;
let outside: Awaited<ReturnType<typeof createOutside>>;

beforeAll(async () => {
  vi.stubEnv('SESSION_SECRET_KEY', 'secret');
  vi.stubEnv('DISCORD_CLIENT_ID', 'client');
  vi.stubEnv('DISCORD_CLIENT_SECRET', 'client-secret');
  vi.stubEnv('DISCORD_CALLBACK_URL', 'https://kpoppop.com/api/auth/discord/redirect');
  outside = await createOutside();
  app = await createApp({ hasSessions: true });
});
beforeEach(async () => {
  await app.reset();
  await app.empty('DiscordUser');
  vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
});
afterAll(async () => {
  await app.close();
  await outside.close();
});

const TOKEN = json({ access_token: 'token', refresh_token: 'refresh', token_type: 'Bearer' });
const profileOf = (id: unknown, fields = {}) =>
  json({ id, username: 'korra', email: 'korra@example.com', verified: true, ...fields });

type Discord = { token?: Reply; profile?: Reply; guilds?: Reply };
const mockDiscord = ({ token = TOKEN, profile = profileOf('80085'), guilds = json([]) }: Discord) =>
  outside.respond(({ host, path, req, body }) => {
    expect(host).toBe('discord.com');
    if (path === '/api/oauth2/token') {
      const sent = Object.fromEntries(new URLSearchParams(body));
      const isRight =
        req.method === 'POST' &&
        req.headers['content-type']?.startsWith('application/x-www-form-urlencoded') &&
        sent.client_id === 'client' &&
        sent.client_secret === 'client-secret' &&
        sent.code === 'abc' &&
        sent.grant_type === 'authorization_code' &&
        sent.redirect_uri === process.env.DISCORD_CALLBACK_URL;
      return isRight ? token : json({ error: 'invalid_client' }, 401);
    }
    if (!/^Bearer \w+$/.test(req.headers.authorization ?? '') || req.method !== 'GET')
      return json({ message: '401: Unauthorized', code: 0 }, 401);
    if (path.endsWith('/users/@me')) return profile;
    if (path.endsWith('/users/@me/guilds')) return guilds;
    throw new Error(`Unexpected ${path}`);
  });

let requests = 0;
/** Each request has another address, unless it gets one, so that it isn't over a limit. */
const browser = (address?: string) => {
  let cookie = '';
  return async (method: 'get' | 'put' | 'post', url: string, body?: object) => {
    const req = request(app.server)[method](url).set('X-Forwarded-Proto', 'https');
    requests++;
    req.set('X-Forwarded-For', address ?? `10.0.${requests >> 8}.${requests & 255}`);
    if (cookie) req.set('Cookie', cookie);
    const response = await within(5000, body ? req.send(body) : req);
    const [set] = response.headers['set-cookie'] ?? [];
    if (set) cookie = set.split(';')[0];
    return response;
  };
};
const START = '/auth/discord/redirect';
/** Goes to Discord, and comes back with what it adds to the URL. */
const logInWithDiscord = async (visit = browser(), query = 'code=abc') => {
  const { headers } = await visit('get', START);
  const state = new URL(headers.location).searchParams.get('state');
  return visit('get', `${START}?${query}&state=${state}`);
};
const sessionOf = async (visit: ReturnType<typeof browser>) =>
  (await visit('get', '/auth/session')).body;

const HOME = 'https://kpoppop.com/register/redirect';
const LOGIN = 'https://kpoppop.com/login';
/** Says that it isn't up to them. */
const FAILED = `${LOGIN}?error=discord`;

describe('Coming back from Discord', () => {
  test('Logs in, and keeps being the same person the next time', async () => {
    await app.reset();
    mockDiscord({});
    for (let i = 0; i < 2; i++) {
      const visit = browser();
      mockDiscord({ token: json({ access_token: `token${i}`, refresh_token: `refresh${i}` }) });
      const { status, headers } = await logInWithDiscord(visit);
      expect([status, headers.location]).toEqual([302, HOME]);
      const [session] = await app.prisma.models.Session.orderBy(({ expiresAt }) =>
        expiresAt.desc()
      ).all();
      expect(+session.expiresAt - Date.now()).toBeGreaterThan(6 * 24 * 60 * 60 * 1000);
      expect(await sessionOf(visit)).toEqual({ discordId: '80085' });
    }
    expect(await app.prisma.models.DiscordUser.all()).toMatchObject([
      { discordId: '80085', accessToken: 'token1', refreshToken: 'refresh1' },
    ]);
  });

  /** Whether nothing is wrong with what Discord says. */
  const token = fc.oneof(
    { weight: 1, arbitrary: fc.constant({ reply: TOKEN, isGood: true }) },
    {
      weight: 2,
      arbitrary: fc
        .oneof(
          badReply,
          fc
            .constantFrom<unknown>(
              {},
              { access_token: null },
              { access_token: '' },
              { access_token: { a: 1 } },
              { access_token: 5 },
              { error: 'invalid_grant' }
            )
            .map((body) => json(body)),
          fc
            .constantFrom('invalid_grant', 'invalid_client', 'invalid_request', 'toString')
            .map((error) => json({ error, error_description: 'No' }, 400))
        )
        .map((reply) => ({ reply, isGood: false })),
    }
  );
  const profile = fc.oneof(
    {
      weight: 2,
      arbitrary: fc
        .record({
          email: fc.constantFrom<unknown>(null, undefined, 'korra@example.com'),
          verified: fc.constantFrom<unknown>(true, false, undefined),
          username: fc.string({ unit: 'binary' }),
        })
        .map((fields) => ({ reply: profileOf('80085', fields), isGood: true })),
    },
    {
      weight: 2,
      arbitrary: fc
        .oneof(
          badReply,
          fc
            // Numbers lose digits, so that could be somebody else
            .constantFrom<unknown>(
              undefined,
              null,
              '',
              80085,
              1e21,
              'abc',
              '1 OR 1',
              {},
              ['1'],
              '\0'
            )
            .map((id) => profileOf(id))
        )
        .map((reply) => ({ reply, isGood: false })),
    }
  );

  test('Always leads to a page, and only to an account when Discord said whose', async () => {
    await fc.assert(
      fc.asyncProperty(
        token,
        profile,
        fc.oneof(badReply, fc.constant(json([]))),
        async (token, profile, guilds) => {
          await app.reset();
          mockDiscord({ token: token.reply, profile: profile.reply, guilds });
          const visit = browser();
          const { status, headers } = await logInWithDiscord(visit);

          // We don't need to know their servers
          const isGood = token.isGood && profile.isGood;
          const isDenied =
            token.reply.kind === 'reply' &&
            token.reply.status === 400 &&
            token.reply.body.includes('invalid_grant');
          expect([status, headers.location]).toEqual([
            302,
            isGood ? HOME : isDenied ? LOGIN : FAILED,
          ]);
          const accounts = await app.prisma.models.DiscordUser.all();
          expect(accounts.map(({ discordId }) => discordId)).toEqual(isGood ? ['80085'] : []);
          expect(await sessionOf(visit)).toEqual(
            isGood ? { discordId: '80085' } : { message: 'Invalid session.' }
          );
        }
      ),
      { numRuns: 200 }
    );
  }, 120_000);

  test('Asks Discord the way it wants, and nobody else', async () => {
    const asked: { path: string; headers: Record<string, unknown>; body: string }[] = [];
    const listen = (redirect?: Reply) => {
      asked.length = 0;
      outside.respond(({ path, req: { headers }, body }) => {
        asked.push({ path, headers, body });
        if (redirect) return redirect;
        return path === '/api/oauth2/token' ? TOKEN : profileOf('80085');
      });
    };

    listen();
    expect((await logInWithDiscord()).headers.location).toBe(HOME);
    const [token, profile, ...others] = asked;
    expect(others).toEqual([]);
    expect(token.headers['content-type']).toBe('application/x-www-form-urlencoded');
    expect(Object.fromEntries(new URLSearchParams(token.body))).toEqual({
      grant_type: 'authorization_code',
      code: 'abc',
      redirect_uri: process.env.DISCORD_CALLBACK_URL,
      client_id: 'client',
      client_secret: 'client-secret',
    });
    expect(profile.path).toBe('/api/users/@me');
    expect(profile.headers.authorization).toBe('Bearer token');

    // The secret would go along
    listen({
      kind: 'reply',
      status: 307,
      body: '',
      headers: { Location: `http://127.0.0.1:${outside.port}/elsewhere/` },
    });
    expect((await logInWithDiscord()).headers.location).toBe(FAILED);
    expect(asked).toHaveLength(1);
  });

  // These are the worst ones: nothing listens to what they cause in the library that logs in
  test.each<[string, Discord]>([
    ['null instead of a token', { token: json(null) }],
    ['half of a token', { token: { kind: 'cut', body: '{"access_token":' } }],
    ['no response for a token', { token: { kind: 'hang' } }],
    ['no end to a token', { token: { kind: 'stall', body: '{' } }],
    ['no response for a profile', { profile: { kind: 'hang' } }],
    ['null instead of a profile', { profile: json(null) }],
  ])('Survives %s', async (_, discord) => {
    mockDiscord(discord);
    const { status, headers } = await logInWithDiscord();
    expect([status, headers.location]).toEqual([302, FAILED]);
    // Still there for others
    mockDiscord({});
    expect((await logInWithDiscord()).headers.location).toBe(HOME);
  });

  test.each([
    '?error=access_denied',
    '?error=access_denied&error_description=The+user+denied',
    '?error=a&error=b',
    '?error=server_error',
    '?error=temporarily_unavailable&error_description=',
  ])('Leads to the login page with %s', async (query) => {
    const isUpToThem = !/server_error|unavailable/.test(query);
    mockDiscord({});
    const { status, headers } = await browser()('get', `/auth/discord/redirect${query}`);
    expect([status, headers.location]).toEqual([302, isUpToThem ? LOGIN : FAILED]);
  });

  test('Is reported when it is up to us or Discord, not when it is up to the visitor', async () => {
    const report = vi.mocked(Logger.prototype.error);
    const reported = async (discord: Discord, query?: string) => {
      report.mockClear();
      mockDiscord(discord);
      await logInWithDiscord(browser(), query);
      // It would be readable in the logs by more people than should
      for (const call of report.mock.calls) expect(`${call}`).not.toContain('client-secret');
      return report.mock.calls.length > 0;
    };
    const refuse = (error: string) => ({ token: json({ error }, 400) });

    expect(await reported({})).toBe(false);
    expect(await reported(refuse('invalid_grant'))).toBe(false);
    expect(await reported({}, 'error=access_denied')).toBe(false);
    expect(await reported(refuse('invalid_client'))).toBe(true);
    expect(await reported({ profile: json({}, 500) })).toBe(true);
  });

  test('Only logs in who started here, not who opens a link of somebody else', async () => {
    mockDiscord({});
    const attacker = browser();
    const { headers } = await attacker('get', START);
    const state = new URL(headers.location).searchParams.get('state');

    const links = [
      `${START}?code=abc`,
      `${START}?code=abc&state=${state}`,
      `${START}?code=a&state=`,
    ];
    for (const link of links) {
      const visit = browser();
      if (link === links[1]) await visit('get', START);
      expect((await visit('get', link)).headers.location).toBe(LOGIN);
      expect(await sessionOf(visit)).toEqual({ message: 'Invalid session.' });
    }
    expect(await app.count('DiscordUser')).toBe(0);
    expect(Logger.prototype.error).not.toHaveBeenCalled();

    // And only once
    const link = `${START}?code=abc&state=${state}`;
    expect((await attacker('get', link)).headers.location).toBe(HOME);
    expect((await attacker('get', link)).headers.location).toBe(LOGIN);
  });

  test('Without a code, asks Discord for one', async () => {
    const { status, headers } = await browser()('get', '/auth/discord/redirect');
    expect(status).toBe(302);
    const { origin, pathname, searchParams } = new URL(headers.location);
    expect(origin + pathname).toBe('https://discord.com/api/oauth2/authorize');
    expect(searchParams.get('redirect_uri')).toBe(process.env.DISCORD_CALLBACK_URL);
    expect(searchParams.get('client_id')).toBe('client');
    expect(searchParams.get('scope').split(' ')).toEqual(
      expect.arrayContaining(['identify', 'email'])
    );
  });
});

describe('Choosing an account', () => {
  const logIn = async () => {
    await app.reset();
    // Asks for a password otherwise, see below
    await app.createUser('korra', { password: null });
    mockDiscord({});
    const visit = browser();
    await logInWithDiscord(visit);
    return visit;
  };
  const isLinked = async () =>
    (await app.prisma.models.DiscordUser.all()).some(({ userId }) => userId !== null);

  test('Never links when Discord does not say that the email is theirs', async () => {
    const weird = fc.constantFrom<unknown>(undefined, null, 'false', 'true', 1, {}, [true], false);
    const email = fc.constantFrom<unknown>(
      undefined,
      null,
      '',
      5,
      true,
      {},
      ['korra@example.com'],
      {
        contains: '@',
      }
    );
    const profile = fc.oneof(
      weird.map((verified) => profileOf('80085', { verified })),
      email.map((email) => profileOf('80085', { email })),
      fc.constant(profileOf('80085', { email: 'thief@example.com' })),
      // Somebody else, who does have that email
      fc.constant(profileOf('80086')),
      badReply
    );
    const visit = await logIn();
    await fc.assert(
      fc.asyncProperty(profile, async (profile) => {
        await app.exec('UPDATE "kpoppop"."DiscordUser" SET "userId" = NULL');
        mockDiscord({ profile });
        const linked = await visit('get', '/auth/discord/linked');
        const link = await visit('put', '/auth/discord/link', { username: 'korra' });

        for (const { status } of [linked, link]) expect([200, 503]).toContain(status);
        expect(linked.status).toBe(link.status);
        // Whose email it is would be a secret of korra
        expect(linked.text).not.toContain('"existing"');
        expect(linked.body.linked).toBeUndefined();
        expect(link.body.linked ?? false).toBe(false);
        expect(await isLinked()).toBe(false);
      }),
      { numRuns: 150 }
    );
  }, 120_000);

  test('Links once Discord is back', async () => {
    const visit = await logIn();
    mockDiscord({ profile: { kind: 'hang' } });
    expect((await visit('put', '/auth/discord/link', { username: 'korra' })).status).toBe(503);
    mockDiscord({});
    const { body } = await visit('get', '/auth/discord/linked');
    expect(body).toMatchObject({ existing: 'korra', email: 'korra@example.com' });
    expect((await visit('put', '/auth/discord/link', { username: 'korra' })).body).toEqual({
      linked: true,
    });
    expect(await sessionOf(visit)).toMatchObject({ username: 'korra', discordId: '80085' });
  });

  test('Is not kept from logging in by a strange refresh token', async () => {
    for (const refresh_token of [undefined, null, 5, {}, ['a']]) {
      await app.reset();
      mockDiscord({ token: json({ access_token: 'token', refresh_token }) });
      expect((await logInWithDiscord()).headers.location).toBe(HOME);
      expect((await app.prisma.models.DiscordUser.first()).refreshToken).toBeNull();
    }
  });

  test('Only links the account they named, and says so from then on', async () => {
    const visit = await logIn();
    const link = async (username: string) =>
      (await visit('put', '/auth/discord/link', { username })).body;
    expect(await link('asami')).toEqual({ linked: false });
    expect(await isLinked()).toBe(false);
    expect(await link('korra')).toEqual({ linked: true });
    expect((await visit('get', '/auth/discord/linked')).body).toEqual({ linked: true });
    mockDiscord({ profile: json({}, 500) });
    expect((await visit('get', '/auth/discord/linked')).body).toEqual({ linked: true });
    // Somebody with another Discord account and the same email
    mockDiscord({ profile: profileOf('80086') });
    const other = browser();
    await logInWithDiscord(other);
    const { body } = await other('get', '/auth/discord/linked');
    expect(body).toMatchObject({ isEmailTaken: true });
    expect(body).not.toHaveProperty('linked');
  });

  test('Says when the username is taken, and only sends what the site needs', async () => {
    const visit = await logIn();
    const { status, body } = await visit('post', '/auth/discord/register', {
      username: 'korra',
      email: 'a@example.com',
    });
    expect([status, body.errors?.User]).toEqual([
      200,
      'The username and/or email is already taken.',
    ]);
    mockDiscord({ profile: profileOf('80085', { avatar: 'a', mfa_enabled: true, locale: 'en' }) });
    expect(Object.keys((await visit('get', '/auth/discord/linked')).body).sort()).toEqual([
      'SocialType',
      'email',
      'existing',
      'hasPassword',
      'id',
      'username',
      'verified',
    ]);
    mockDiscord({ profile: json({}, 500) });
    await visit('get', '/auth/discord/linked');
    expect(Logger.prototype.error).toHaveBeenCalled();
    for (const call of vi.mocked(Logger.prototype.error).mock.calls)
      expect(`${call}`).not.toMatch(/\btoken\b/);
  });

  test('Asks to log in again when our access ended', async () => {
    const visit = await logIn();
    mockDiscord({ profile: json({ message: '401: Unauthorized', code: 0 }, 401) });
    expect((await visit('get', '/auth/discord/linked')).status).toBe(403);
    expect(await isLinked()).toBe(false);
  });
});

describe('An account that somebody made with your email', () => {
  const PASSWORD = 'password of a thief';
  /** They stay logged in, and wait for you to use it. */
  const setUp = async () => {
    const body = { username: 'korra', email: 'korra@example.com', password: PASSWORD };
    const thief = browser();
    expect((await thief('post', '/user/register', { ...body, recaptcha: 'solved' })).status).toBe(
      201
    );
    expect((await thief('post', '/user/login', body)).status).toBe(201);
    expect(await sessionOf(thief)).toMatchObject({ username: 'korra' });
    const others = browser();
    await app.prisma.models.User.create({
      // The id starts the same as that of korra
      id: 10,
      username: 'asami',
      email: 'asami@example.com',
    });
    const { password } = await app.prisma.models.User.first({ id: 1 });
    await app.prisma.models.User.where({ username: 'asami' }).updateFirst({ password });
    await others('post', '/user/login', { username: 'asami', password: PASSWORD });

    mockDiscord({});
    const you = browser();
    await logInWithDiscord(you);
    expect((await you('get', '/auth/discord/linked')).body).toMatchObject({
      existing: 'korra',
      hasPassword: true,
    });
    return { thief, you, others };
  };
  const canLogIn = async () =>
    (await browser()('post', '/user/login', { username: 'korra', password: PASSWORD })).status ===
    201;

  test.each([{}, { password: '' }, { password: 'guess' }, { reset: false }])(
    'Is not linked with %j, so you know that it is not yours',
    async (proof) => {
      const { you } = await setUp();
      const { status, body } = await you('put', '/auth/discord/link', {
        username: 'korra',
        ...proof,
      });
      // An empty one isn't a password
      expect([status, body]).toEqual(
        proof.password === ''
          ? [400, expect.anything()]
          : [200, { linked: false, needsPassword: true }]
      );
      expect(await app.prisma.models.DiscordUser.first()).toMatchObject({ userId: null });
      expect(await canLogIn()).toBe(true);
    }
  );

  test('Is only yours after you take it', async () => {
    const { thief, you, others } = await setUp();
    const body = { username: 'korra', reset: true };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: true });

    expect(await sessionOf(you)).toMatchObject({ username: 'korra', discordId: '80085' });
    expect(await sessionOf(thief)).toEqual({ message: 'Invalid session.' });
    expect((await thief('get', '/user/profile/settings')).status).toBe(403);
    expect(await canLogIn()).toBe(false);
    // Nobody else notices
    expect(await sessionOf(others)).toMatchObject({ username: 'asami' });
  });

  test('Does not let you try many passwords', async () => {
    await setUp();
    const you = browser('10.1.1.1');
    await logInWithDiscord(you);
    const statuses = [];
    for (let i = 0; i < 12; i++) {
      const body = { username: 'korra', password: `guess ${i}` };
      statuses.push((await you('put', '/auth/discord/link', body)).status);
    }
    expect(statuses).toEqual([...Array(10).fill(200), 429, 429]);
  });

  test('Works both ways when you do know the password', async () => {
    const { you, thief } = await setUp();
    const body = { username: 'korra', password: PASSWORD };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: true });
    expect(await sessionOf(you)).toMatchObject({ username: 'korra' });
    expect(await sessionOf(thief)).toMatchObject({ username: 'korra' });
    expect(await canLogIn()).toBe(true);
  });

  /** Waits for `go` before it responds. */
  const slowly = () => {
    let go = () => {};
    const reply = new Promise<Reply>((resolve) => (go = () => resolve(json({}, 500))));
    return { reply, go: () => go() };
  };

  test('Is not kept with a request that ends after you took it', async () => {
    const { thief, you } = await setUp();
    // Changes their session, which saves it after Discord responds
    const { headers } = await thief('get', START);
    const state = new URL(headers.location).searchParams.get('state');
    const { reply, go } = slowly();
    outside.respond(({ path }) => (path === '/api/oauth2/token' ? reply : profileOf('80085')));
    const pending = thief('get', `${START}?code=fake&state=${state}`);
    await new Promise((resolve) => setTimeout(resolve, 50));

    const body = { username: 'korra', reset: true };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: true });
    go();
    await pending;
    expect(await sessionOf(thief)).toEqual({ message: 'Invalid session.' });
    // The chat server lets in every session that is there
    const sessions = await app.prisma.models.Session.all();
    expect(sessions.filter(({ data }) => data.includes('"user":{"id":1}'))).toEqual([]);
  });

  test('Is not kept by logging in at the same moment', async () => {
    for (let delay = 0; delay < 100; delay += 10) {
      await app.reset();
      await app.empty('DiscordUser');
      await app.empty('Session');
      const { you } = await setUp();
      const thief = browser();
      const taking = you('put', '/auth/discord/link', { username: 'korra', reset: true });
      await new Promise((resolve) => setTimeout(resolve, delay));
      await Promise.all([
        thief('post', '/user/login', { username: 'korra', password: PASSWORD }),
        taking,
      ]);
      expect((await taking).body).toEqual({ linked: true });
      expect(await sessionOf(thief)).toEqual({ message: 'Invalid session.' });
      const sessions = await app.prisma.models.Session.all();
      expect(sessions.filter(({ data }) => data.includes('"user":{"id":1}'))).toEqual([]);
    }
  }, 30_000);

  test('Stays as it is when it can not be linked', async () => {
    const { you, thief } = await setUp();
    // In another tab, just before this one
    const { id } = await app.createUser('mako');
    await app.exec(`UPDATE "kpoppop"."DiscordUser" SET "userId" = ${id}`);
    const body = { username: 'korra', reset: true };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: false });
    expect(await canLogIn()).toBe(true);
    expect(await sessionOf(thief)).toMatchObject({ username: 'korra' });
  });

  test('Is not offered when it is banned, which would ban you too', async () => {
    const { you } = await setUp();
    await app.exec(`UPDATE "kpoppop"."User" SET "status" = 'BANNED'`);
    const { body: linked } = await you('get', '/auth/discord/linked');
    expect(linked).toMatchObject({ isEmailTaken: true });
    expect(linked).not.toHaveProperty('existing');
    const body = { username: 'korra', reset: true };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: false });
  });

  test('Goes to one Discord when two want it at once', async () => {
    const { you } = await setUp();
    // Which one it is depends on the access they have
    outside.respond(({ path, req, body }) => {
      if (path === '/api/oauth2/token')
        return json({ access_token: body.includes('code=other') ? 'other' : 'token' });
      return profileOf(req.headers.authorization === 'Bearer other' ? '80086' : '80085');
    });
    const other = browser();
    await logInWithDiscord(other, 'code=other');
    const body = { username: 'korra', reset: true };
    const responses = await Promise.all(
      [you, other].map((visit) => visit('put', '/auth/discord/link', body))
    );
    expect(responses.map(({ status }) => status)).toEqual([200, 200]);
    expect(responses.map(({ body }) => body.linked).sort()).toEqual([false, true]);
  });

  test('Goes to who was first, also when that was just now', async () => {
    const { you } = await setUp();
    const { transaction } = app.prisma;
    vi.spyOn(app.prisma, 'transaction').mockImplementationOnce(async (...args: any[]) => {
      await app.prisma.models.DiscordUser.create({ discordId: '80086', userId: 1 });
      return (transaction as any).apply(app.prisma, args);
    });
    const body = { username: 'korra', reset: true };
    const response = await you('put', '/auth/discord/link', body);
    expect([response.status, response.body]).toEqual([200, { linked: false }]);
    expect(await canLogIn()).toBe(true);
  });

  test('Needs somebody who is logged in', async () => {
    await setUp();
    const body = { username: 'korra', reset: true };
    expect((await browser()('put', '/auth/discord/link', body)).status).toBe(403);
  });

  test('Can not be taken by who does not have the email', async () => {
    const { you, thief } = await setUp();
    mockDiscord({ profile: profileOf('80085', { email: 'thief@example.com' }) });
    const body = { username: 'korra', reset: true, password: PASSWORD };
    expect((await you('put', '/auth/discord/link', body)).body).toEqual({ linked: false });
    mockDiscord({ profile: { kind: 'hang' } });
    expect((await you('put', '/auth/discord/link', body)).status).toBe(503);
    expect(await sessionOf(thief)).toMatchObject({ username: 'korra' });
    expect(await canLogIn()).toBe(true);
  });
});
