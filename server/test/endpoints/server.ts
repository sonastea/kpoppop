import { INestApplication } from '@nestjs/common';
import { MulterModule } from '@nestjs/platform-express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import cookieParser from 'cookie-parser';
import { createHmac } from 'crypto';
import expressSession from 'express-session';
import { memoryStorage } from 'multer';
import passport from 'passport';
import { Client } from 'pg';
import request from 'supertest';
import { vi } from 'vitest';
import { SEED, type Visitor } from './seed';

// This also has to run with the code of before Prisma 8, see scripts/compare-prisma.sh. So it can't
// use Prisma itself, only what both versions have.

const SECRET = 'secret';

export type Send = {
  method: string;
  url: string;
  body?: unknown;
  /** Sent as a form. `file` is the content, which says what the detector thinks of it. */
  files?: { field: string; name: string; type: string; content: string }[];
};

const sign = (sid: string) =>
  `s:${sid}.${createHmac('sha256', SECRET).update(sid).digest('base64').replace(/=+$/, '')}`;

/** What differs every time, even with the same version. */
export const normalize = (text: string) =>
  text
    .replace(/\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}/g, '<hash>')
    .replace(/20(2[6-9]|[3-9]\d)-\d\d-\d\d[T ]\d\d:\d\d:\d\d(\.\d+)?(Z|\+00(:00)?)?/g, '<now>')
    .replace(/\w{3}, \d\d \w{3} 20\d\d \d\d:\d\d:\d\d GMT/g, '<now>')
    .replace(/(originalMaxAge\W+)(604799\d{3}|604800000)/g, '$1<week>')
    .replace(/connect\.sid=s%3A[^;]+/g, 'connect.sid=<sid>')
    .replace(/"(id|sid)": ?"(?!seed-)[\w-]{32}"/g, '"$1":"<sid>"')
    .replace(/(?!00000000)[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/g, '<uuid>');

const HEADERS = ['content-type', 'cache-control', 'location', 'set-cookie', 'retry-after'];

/** Everything of the server except the Discord bot, with stand-ins for other sites. */
export const startServer = async () => {
  Object.assign(process.env, {
    SESSION_SECRET_KEY: SECRET,
    NODE_ENV: 'production',
    DISCORD_CLIENT_ID: 'client',
    DISCORD_CLIENT_SECRET: 'secret',
    DISCORD_CALLBACK_URL: 'https://kpoppop.com/api/auth/discord/redirect',
  });
  // Imported here because some connect to the database right away
  const { AppController } = await import('src/app.controller');
  const { AuthController } = await import('src/auth/auth.controller');
  const { AuthService } = await import('src/auth/auth.service');
  const { CaptchaService } = await import('src/auth/captcha.service');
  const { DiscordController } = await import('src/auth/discord.controller');
  const { DiscordAuthService } = await import('src/auth/discord.service');
  const { LocalSerializer } = await import('src/auth/serializers/local.serializer');
  const { DiscordStrategy } = await import('src/auth/strategies/discord.strategy');
  const { LocalStrategy } = await import('src/auth/strategies/local.strategy');
  const { PrismaService } = await import('src/database/prisma.service');
  const { configureHttp } = await import('src/http');
  const { LimitsService } = await import('src/limits/limits.service');
  const { MemeController } = await import('src/meme/meme.controller');
  const { MemeService } = await import('src/meme/meme.service');
  const { prismaSessionStore } = await import('src/store/prisma-session-store');
  const { UserController } = await import('src/user/user.controller');
  const { UserService } = await import('src/user/user.service');

  const module = await Test.createTestingModule({
    imports: [
      MulterModule.register({ storage: memoryStorage() }),
      PassportModule.register({ session: true }),
      ThrottlerModule.forRoot([{ ttl: 1000, limit: 10000 }]),
    ],
    controllers: [AppController, AuthController, DiscordController, MemeController, UserController],
    providers: [
      AuthService,
      DiscordAuthService,
      DiscordStrategy,
      LocalSerializer,
      LocalStrategy,
      MemeService,
      PrismaService,
      UserService,
      { provide: LimitsService, useValue: new LimitsService() },
      {
        provide: CaptchaService,
        useValue: { verify: async (token: unknown) => token === 'solved' },
      },
    ],
  }).compile();

  // Discord gives you the token `token-CODE`, and that says whose account it is
  const discordProfile = (token: string | null) => {
    const name = token?.replace(/^(Bearer )?token-/, '');
    const id = `d-${name}`;
    const email = name === 'nomail' ? null : `${name}@example.com`;
    return { id, username: name, email, verified: name !== 'unverified', avatar: 'a', flags: 1 };
  };
  Object.assign((module.get(DiscordStrategy) as any)._oauth2, {
    getOAuthAccessToken: (code: string, _params: object, done: any) =>
      done(null, `token-${code}`, `refresh-${code}`, {}),
    get: (url: string, token: string, done: any) =>
      done(null, JSON.stringify(url.endsWith('@me') ? discordProfile(token) : [])),
  });
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    if (url.startsWith('https://discord.com/'))
      return Response.json(discordProfile(new Headers(options.headers).get('Authorization')));
    if (url.endsWith('/private_detector:predict')) {
      const [{ b64 }] = JSON.parse(options.body as string).instances;
      return Response.json({ predictions: [[Number(Buffer.from(b64, 'base64').toString())]] });
    }
    throw new Error(`Unexpected request to ${url}`);
  });

  const app: INestApplication = module.createNestApplication({ logger: false });
  configureHttp(app as NestExpressApplication);
  // Like main.ts
  app.use(cookieParser());
  app.use(passport.initialize());
  app.use(
    expressSession({
      cookie: {
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
        secure: true,
        domain: '.kpoppop.com',
        sameSite: 'lax',
      },
      resave: false,
      saveUninitialized: false,
      store: prismaSessionStore,
      secret: SECRET,
    })
  );
  // Once, or supertest listens on a new port for every request until there are none left
  await app.listen(0, '127.0.0.1');

  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  await database.query(`SET search_path = "kpoppop"; SET TIME ZONE 'UTC'`);
  const { rows } = await database.query<{ name: string }>(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = 'kpoppop' AND table_name NOT LIKE '\\_%migrations' ORDER BY 1`
  );
  const tables = rows.map(({ name }) => name);
  const readTables = tables
    .map((name) => `SELECT '${name}' AS name, to_jsonb(t)::text AS row FROM "${name}" t`)
    .join(' UNION ALL ');

  const readDatabase = async () =>
    (await database.query<{ name: string; row: string }>(readTables)).rows
      .map(({ name, row }) => `${name} ${normalize(row)}`)
      .sort();

  let before: string[] | undefined;
  let visits = 0;

  return {
    routes: (app.getHttpAdapter().getInstance().router.stack as any[]).flatMap(({ route }) =>
      route
        ? Object.keys(route.methods).map((method) => ({
            name: `${method.toUpperCase()} ${route.path}`,
            matches: (send: Send) =>
              send.method.toLowerCase() === method &&
              new RegExp(`^${route.path.replace(/:\w+/g, '[^/]+')}$`).test(send.url.split('?')[0]),
          }))
        : []
    ),

    /** Sends some requests one after another, starting with the same database every time. */
    visit: async (visitor: Visitor, sends: Send[]) => {
      if (!before) {
        const names = tables.map((name) => `"${name}"`).join();
        await database.query(`TRUNCATE ${names} RESTART IDENTITY CASCADE`);
        await database.query(SEED);
        before = await readDatabase();
      }

      // Every visitor has an address, so none of them go over the limits
      const address = `10.0.${visits >> 8}.${visits++ & 255}`;
      let cookie: string | undefined =
        visitor === 'nobody' ? undefined : encodeURIComponent(sign(`seed-${visitor}`));
      const responses = [];
      for (const { method, url, body, files } of sends) {
        const req = request(app.getHttpServer())
          [method.toLowerCase() as 'get'](url)
          .set('X-Forwarded-Proto', 'https')
          .set('X-Forwarded-For', address)
          .redirects(0);
        if (cookie) req.set('Cookie', `connect.sid=${cookie}`);
        if (files) {
          for (const { field, name, type, content } of files)
            req.attach(field, Buffer.from(content), { filename: name, contentType: type });
          for (const [name, value] of Object.entries(body ?? {})) req.field(name, value);
        }
        const { status, headers, text } = await (files ? req : req.send(body as object));

        const newCookie = /connect\.sid=([^;]*)/.exec(String(headers['set-cookie'] ?? ''));
        if (newCookie) cookie = newCookie[1] || undefined;

        const isJson = headers['content-type']?.startsWith('application/json');
        const content = normalize(text);
        responses.push({
          status,
          headers: Object.fromEntries(
            HEADERS.filter((name) => name in headers).map((name) => [
              name,
              normalize(String(headers[name])),
            ])
          ),
          body: isJson && content ? JSON.parse(content) : content,
        });
      }

      const after = await readDatabase();
      const without = (rows: string[], others: string[]) => {
        const left = [...others];
        return rows.filter((row) => {
          const index = left.indexOf(row);
          if (index >= 0) left.splice(index, 1);
          return index < 0;
        });
      };
      const removed = without(before, after);
      const added = without(after, before);
      // A failed insert also skips an id
      if (removed.length || added.length || sends.some(({ method }) => method !== 'GET'))
        before = undefined;
      return { responses, removed, added };
    },

    stop: async () => {
      await app.close();
      await database.end();
      vi.unstubAllGlobals();
    },
  };
};
