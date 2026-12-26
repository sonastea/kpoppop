import { PGlite } from '@electric-sql/pglite';
import { INestApplication } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { execFile } from 'child_process';
import { NextFunction, Request, Response } from 'express';
import { AuthController } from 'src/auth/auth.controller';
import { AuthService } from 'src/auth/auth.service';
import { CaptchaService } from 'src/auth/captcha.service';
import { DiscordController } from 'src/auth/discord.controller';
import { DiscordAuthService } from 'src/auth/discord.service';
import { LocalSerializer } from 'src/auth/serializers/local.serializer';
import { LocalStrategy } from 'src/auth/strategies/local.strategy';
import { CreateMeme, CreateUser } from 'src/database/models';
import { PrismaService } from 'src/database/prisma.service';
import { LimitsService } from 'src/limits/limits.service';
import { MemeController } from 'src/meme/meme.controller';
import { MemeService } from 'src/meme/meme.service';
import { UserController } from 'src/user/user.controller';
import { UserService } from 'src/user/user.service';
import request from 'supertest';
import { promisify } from 'util';

type SessionUser = { id?: number; discordId?: string };

/** An in-memory Postgres with the real migrations, which the real client connects to. */
export const createDatabase = async () => {
  const database = await PGlite.create();
  const server = new PGLiteSocketServer({ db: database, port: 0, maxConnections: 10 });
  await server.start();
  const url = `postgresql://postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  await promisify(execFile)('npx', ['prisma', 'db', 'migrate', '--db', url]);
  process.env.DATABASE_URL = url;
  const prisma = new PrismaService();

  const stop = async () => {
    await prisma.onModuleDestroy();
    await server.stop();
    await database.close();
  };
  return { prisma, stop, database };
};

/** The real controllers, guards and queries on an in-memory Postgres. */
export const createApp = async ({ limit = 10000 } = {}) => {
  const { prisma, stop } = await createDatabase();

  const module = await Test.createTestingModule({
    imports: [
      PassportModule.register({ session: true }),
      ThrottlerModule.forRoot([{ ttl: 1000, limit }]),
    ],
    controllers: [AuthController, DiscordController, MemeController, UserController],
    providers: [
      AuthService,
      DiscordAuthService,
      LocalSerializer,
      LocalStrategy,
      MemeService,
      UserService,
      { provide: PrismaService, useValue: prisma },
      { provide: LimitsService, useValue: new LimitsService() },
      {
        provide: CaptchaService,
        useValue: { verify: async (token: unknown) => token === 'solved' },
      },
    ],
  }).compile();

  const app: INestApplication = module.createNestApplication({ logger: false });
  // Stands in for express-session: the `session` header says who is logged in
  app.use((req: Request, _res: Response, next: NextFunction) => {
    const user = req.get('session');
    const callback = (done?: () => void) => done?.();
    Object.assign(req, {
      session: {
        regenerate: callback,
        save: callback,
        ...(user && { passport: { user: JSON.parse(user) } }),
      },
    });
    next();
  });
  await app.init();

  return {
    prisma,
    close: async () => {
      await app.close();
      await stop();
    },
    reset: () =>
      prisma.db.execute(
        prisma.db.raw.sql`TRUNCATE "kpoppop"."User" RESTART IDENTITY CASCADE`
          .affectedCount()
          .build()
      ),

    count: async (model: 'User' | 'Comment' | 'SocialMedia') =>
      (await prisma.orm[model].aggregate(({ count }) => ({ total: count() }))).total,

    /** Send a request, logged in as `user` when there is one. */
    send: (
      method: 'get' | 'post' | 'put' | 'delete',
      url: string,
      { as, body }: { as?: SessionUser; body?: object } = {}
    ) => {
      const session = as && JSON.stringify(as.id ? { id: as.id } : { discordId: as.discordId });
      const req = request(app.getHttpServer())[method](url);
      if (session) req.set('session', session);
      return body ? req.send(body) : req;
    },

    createUser: (username: string, data: Partial<CreateUser> = {}) =>
      prisma.orm.User.create({ username, email: `${username}@example.com`, ...data }),

    createMeme: (authorId: number, data: Partial<CreateMeme> = {}) =>
      prisma.orm.Meme.create({
        title: 'Meme',
        url: 'https://example.com/a.png',
        resource: 'URL',
        authorId,
        ...data,
      }),
  };
};

export type TestApp = Awaited<ReturnType<typeof createApp>>;
