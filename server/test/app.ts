import { PGlite } from '@electric-sql/pglite';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { Prisma, PrismaClient } from '@prisma/client';
import { DynamicModule } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { readFileSync } from 'fs';
import type { Redis } from 'ioredis';
import { PrismaPGlite } from 'pglite-prisma-adapter';
import { AuthModule } from 'src/auth/auth.module';
import { CaptchaService } from 'src/auth/captcha.service';
import { DiscordStrategy } from 'src/auth/strategies/discord.strategy';
import { PrismaService } from 'src/database/prisma.service';
import { configureHttp } from 'src/http';
import { InboxesService } from 'src/inboxes/inboxes.service';
import { LimitsService } from 'src/limits/limits.service';
import { MemeModule } from 'src/meme/meme.module';
import { configureSessions } from 'src/sessions';
import { UserModule } from 'src/user/user.module';
import request from 'supertest';
import { inject } from 'vitest';

type SessionUser = { id?: number; discordId?: string };

/** The real controllers, guards and queries on an in-memory Postgres. */
export const createApp = async ({
  limit,
  hasSessions,
  redis,
}: {
  limit?: number;
  /** The real ones, with a cookie. The `session` header doesn't work then. */
  hasSessions?: boolean;
  /** What the chat server keeps its inboxes in. */
  redis?: Pick<Redis, 'on' | 'del' | 'disconnect'>;
} = {}) => {
  const database = new PGlite();
  await database.exec(inject('schema'));
  // Not in the schema, because Prisma doesn't know about triggers
  const triggers = 'prisma/migrations/20261231030000_count_meme_likes/migration.sql';
  await database.exec(readFileSync(triggers, 'utf8'));
  const prisma = new PrismaClient({ adapter: new PrismaPGlite(database) });

  /** Takes the place of the modules with everything that is outside of the server. */
  const outside: DynamicModule = {
    module: class OutsideModule {},
    global: true,
    providers: [
      { provide: PrismaService, useValue: prisma },
      { provide: LimitsService, useValue: new LimitsService() },
    ],
    exports: [PrismaService, LimitsService],
  };

  const builder = Test.createTestingModule({
    imports: [
      ThrottlerModule.forRoot([{ ttl: 1000, limit: limit ?? 10000 }]),
      outside,
      AuthModule,
      MemeModule,
      UserModule,
    ],
  })
    .overrideProvider(CaptchaService)
    .useValue({ verify: async (token: unknown) => token === 'solved' })
    .overrideProvider(InboxesService)
    .useValue(new InboxesService(redis as Redis));
  // Needs what Discord knows us by, and there is no session to log in to
  if (!hasSessions) builder.overrideProvider(DiscordStrategy).useValue({});
  const module = await builder.compile();

  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureHttp(app);
  if (hasSessions) configureSessions(app);
  // Stands in for express-session: the `session` header says who is logged in
  else
    app.use((req: Request, _res: Response, next: NextFunction) => {
      const user = req.get('session');
      const callback = (done?: () => void) => done?.();
      Object.assign(req, {
        session: {
          regenerate: callback,
          save: callback,
          destroy: callback,
          ...(user && { passport: { user: JSON.parse(user) } }),
        },
      });
      next();
    });
  // Otherwise supertest listens on another port for each request, until there are none left
  await app.listen(0, '127.0.0.1');
  let requests = 0;

  return {
    prisma,
    server: app.getHttpServer(),
    close: () => app.close(),
    reset: () => prisma.$executeRaw`TRUNCATE "User" RESTART IDENTITY CASCADE`,

    /** Send a request, logged in as `user` when there is one. */
    send: (
      method: 'get' | 'post' | 'put' | 'delete',
      url: string,
      { as, body }: { as?: SessionUser; body?: object } = {}
    ) => {
      const session = as && JSON.stringify(as.id ? { id: as.id } : { discordId: as.discordId });
      // From another visitor each time, so that nobody goes over a limit unless that is tested
      if (!limit) requests++;
      const address = `10.${requests >> 16}.${(requests >> 8) & 255}.${requests & 255}`;
      const req = request(app.getHttpServer())[method](url).set('X-Forwarded-For', address);
      if (session) req.set('session', session);
      return body ? req.send(body) : req;
    },

    createUser: (username: string, data: Partial<Prisma.UserCreateInput> = {}) =>
      prisma.user.create({
        data: { username, email: `${username}@example.com`, password: 'hash', ...data },
      }),

    createMeme: (authorId: number, data: Partial<Prisma.MemeUncheckedCreateInput> = {}) =>
      prisma.meme.create({
        data: {
          title: 'Meme',
          url: 'https://example.com/a.png',
          resource: 'URL',
          authorId,
          ...data,
        },
      }),
  };
};

export type TestApp = Awaited<ReturnType<typeof createApp>>;
