import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { days, hours, minutes } from '@nestjs/throttler';
import { and } from '@prisma/orm-postgres/orm-client';
import { Request } from 'express';
import { SessionData, Store } from 'express-session';
import Joi from 'joi';
import { Collections, PrismaService } from 'src/database/prisma.service';
import { messageOf } from 'src/errors';
import { id, text } from 'src/validation';

type Callback<T = void> = (error?: unknown, result?: T) => void;

const PRUNE_INTERVAL = minutes(10);
/** How much longer a session has to last before that is saved, or every request would write. */
const TOUCH_INTERVAL = hours(1);

const age = Joi.number().positive().allow(null);
/**
 * What has to be right in a session. express-session never responds with another age, and
 * another user can't be looked up. There is none before they are back from Discord.
 */
const StoredSession = Joi.object({
  cookie: Joi.object({ originalMaxAge: age, maxAge: age }).unknown().required(),
  passport: Joi.object({
    user: Joi.alternatives(
      Joi.object({ id: id.required() }),
      Joi.object({ discordId: text.required() })
    ),
  }),
})
  .unknown()
  .required()
  .prefs({ convert: false });

/** Outside of the promise, or what the callback throws would be taken for an error of ours. */
const respond = <T>(promise: Promise<T>, callback: Callback<T> = () => {}) => {
  promise.then(
    (result) => setImmediate(callback, null, result),
    (error) => setImmediate(callback, error)
  );
};

const expiryOf = ({ cookie }: SessionData) => new Date(Date.now() + (cookie.maxAge ?? days(1)));

/** Keeps sessions in the database, where the chat server reads them as well. */
@Injectable()
export class PrismaSessionStore extends Store implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaSessionStore.name);
  /** When each session of a current request ends, for those that are in the database. */
  private readonly savedExpiry = new WeakMap<object, number>();
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  onModuleInit() {
    this.timer = setInterval(() => this.prune(), PRUNE_INTERVAL);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  get(sid: string, callback: Callback<SessionData | null>) {
    respond(this.find(sid), callback);
  }

  set(sid: string, session: SessionData, callback?: Callback) {
    respond(this.save(sid, session), callback);
  }

  destroy(sid: string, callback?: Callback) {
    respond(this.delete(sid), callback);
  }

  /** After every request that didn't change the session. */
  touch(sid: string, session: SessionData, callback?: Callback) {
    respond(this.extend(sid, session), callback);
  }

  /** What `get` found becomes the session of a request here, which is what `touch` gets later. */
  createSession(request: Request, data: SessionData) {
    const { expires } = data.cookie;
    const session = super.createSession(request, data);
    if (expires) this.savedExpiry.set(session, +new Date(expires));
    return session;
  }

  /** Deletes the ones that ended. Nobody can use those, so it doesn't matter when. */
  async prune() {
    try {
      await this.prisma.models.Session.where((session) =>
        session.expiresAt.lte(new Date())
      ).deleteAndCount();
    } catch (error) {
      this.logger.error(`Unable to delete old sessions: ${messageOf(error)}`);
    }
  }

  private async find(sid: string): Promise<SessionData | null> {
    const found = await this.row(sid).catch((error) => {
      this.logger.error(`Unable to load a session: ${messageOf(error)}`);
      // Not the same as being logged out, which the client would forget who they are for
      throw new ServiceUnavailableException();
    });
    if (!found || found.expiresAt <= new Date()) return null;

    try {
      const data: SessionData = Joi.attempt(JSON.parse(found.data), StoredSession);
      return { ...data, cookie: { ...data.cookie, expires: found.expiresAt } };
    } catch {
      // Without the error, which has what is in the session
      this.logger.error('Ignored a session with invalid data');
      return null;
    }
  }

  private async row(sid: string) {
    return this.prisma.models.Session.where({ sid }).select('data', 'expiresAt').first();
  }

  private async save(sid: string, session: SessionData) {
    const data = { data: JSON.stringify(session), expiresAt: expiryOf(session) };
    // Never adds it again, because somebody could have logged out in the meantime
    const update = ({ Session }: Collections) =>
      Session.where({ sid })
        .where((session) => session.expiresAt.gt(new Date()))
        .updateAndCount(data);
    const create = async (models: Collections) => {
      // Not an upsert, which fails when the same one is saved twice at once: Postgres only expects
      // a conflict on one of the unique columns
      const created = [{ id: sid, sid, ...data }];
      if (!(await models.Session.createAndCount(created, { onConflict: 'skip' })))
        await update(models);
    };

    const id = session.passport?.user?.id;
    if (this.savedExpiry.has(session)) await update(this.prisma.models);
    else if (!id) await create(this.prisma.models);
    // The chat server lets in every session that is there, so there can't be one of a password that
    // the account doesn't have anymore. The lock makes `linkUserToDiscord` wait until this is
    // saved, or the other way around.
    else
      await this.prisma.transaction(async (models) => {
        const user = await models.User.where({ id })
          .where(({ password }) => password.isNotNull())
          .select('id')
          .forShare()
          .first();
        if (!user) throw new UnauthorizedException();
        await create(models);
      });
    this.savedExpiry.set(session, +data.expiresAt);
  }

  private async extend(sid: string, session: SessionData) {
    const expiresAt = expiryOf(session);
    const savedExpiry = this.savedExpiry.get(session);
    if (savedExpiry !== undefined && +expiresAt - savedExpiry < TOUCH_INTERVAL) return;
    // Only when it's still there and hasn't ended, and not when another request extended it further
    await this.prisma.models.Session.where({ sid })
      .where((session) => and(session.expiresAt.gt(new Date()), session.expiresAt.lt(expiresAt)))
      .updateAndCount({ expiresAt });
  }

  private async delete(sid: string) {
    await this.prisma.models.Session.where({ sid }).deleteAndCount();
  }
}
