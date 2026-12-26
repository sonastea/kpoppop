import { SessionData, Store } from 'express-session';
import { PrismaService } from 'src/database/prisma.service';
import { callbackify } from 'util';

const ONE_DAY = 24 * 60 * 60 * 1000;
const CHECK_PERIOD = 2 * 60 * 1000;

const expirationOf = ({ cookie }: SessionData) =>
  new Date(Date.now() + (cookie?.maxAge ?? ONE_DAY));

const ignore = () => {};

/** Keeps the sessions of express-session in the database. */
export class PrismaSessionStore extends Store {
  constructor(private readonly prisma: PrismaService) {
    super();
    setInterval(
      () => this.prune().catch((error) => console.error('Deleting expired sessions:', error)),
      CHECK_PERIOD
    ).unref();
  }

  async load(sid: string): Promise<SessionData | undefined> {
    const session = await this.prisma.orm.Session.where({ sid }).first();
    if (session && session.expiresAt > new Date()) return JSON.parse(session.data);
  }

  async prune(): Promise<void> {
    await this.prisma.orm.Session.where(({ expiresAt }) =>
      expiresAt.lte(new Date())
    ).deleteAndCount();
  }

  get(sid: string, callback: (error: any, session?: SessionData | null) => void): void {
    callbackify(() => this.load(sid))(callback);
  }

  set(sid: string, session: SessionData, callback: (error?: any) => void = ignore): void {
    callbackify(async () => {
      const values = { sid, expiresAt: expirationOf(session), data: JSON.stringify(session) };
      await this.prisma.orm.Session.upsert({ create: { id: sid, ...values }, update: values });
    })(callback);
  }

  /** Doesn't bring back a session that was deleted in the meantime, by logging out. */
  touch(sid: string, session: SessionData, callback: (error?: any) => void = ignore): void {
    callbackify(async () => {
      const { Session } = this.prisma.orm;
      const saved = await Session.where({ sid }).select('data').first();
      if (!saved) return;
      const data = JSON.stringify({ ...JSON.parse(saved.data), cookie: session.cookie });
      await Session.where({ sid }).updateAndCount({ expiresAt: expirationOf(session), data });
    })(callback);
  }

  destroy(sid: string, callback: (error?: any) => void = ignore): void {
    callbackify(async () => {
      await this.prisma.orm.Session.where({ sid }).deleteAndCount();
    })(callback);
  }
}

export const prismaSessionStore = new PrismaSessionStore(new PrismaService());
