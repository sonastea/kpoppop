import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DiscordUser as User } from 'passport-discord-auth';
import { and } from '@prisma/orm-postgres/orm-client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from 'src/database/prisma.service';
import { isTaken, messageOf, orNotFound } from 'src/errors';

const LOG_IN_AGAIN = 'Log in with Discord again.';

/** Not as a number, that loses digits and could be the id of somebody else. */
export const isDiscordId = (id: unknown): id is string =>
  typeof id === 'string' && /^\d{1,20}$/.test(id);

/** Undefined when they don't have one, or when it could be of somebody else. */
export const verifiedEmailOf = ({ email, verified }: Partial<User>): string | undefined =>
  // It's from Discord, so it could be anything
  (verified as unknown) === true && typeof email === 'string' && email ? email : undefined;

@Injectable()
export class DiscordAuthService {
  private readonly logger = new Logger(DiscordAuthService.name);

  constructor(private readonly prisma: PrismaService) {}

  async findOne(discordId?: string) {
    if (!discordId) return null;
    const found = await this.prisma.models.DiscordUser.where({ discordId })
      .select('discordId')
      .include('user', (user) => user.select('id', 'username', 'displayname', 'role', 'photo'))
      .first();
    return found && { discordId: found.discordId, ...found.user };
  }

  async findOneWithCredentials(discordId: string) {
    const account = await this.prisma.models.DiscordUser.where({ discordId })
      .select('accessToken')
      .include('user', (user) => user.select('id'))
      .first();
    if (!account) throw new ForbiddenException(LOG_IN_AGAIN);
    return account;
  }

  /**
   * Without a user when they're new. The site then asks them to make a local account, or to link
   * the one they have.
   */
  async validateUser(data: {
    discordId: string;
    accessToken: string;
    refreshToken: string | null;
  }) {
    return this.prisma.models.DiscordUser.upsert({
      create: data,
      update: data,
      conflictOn: ['discordId'],
    });
  }

  async createLocalUserAndConnect(data: { username: string; email: string }, discordId: string) {
    try {
      return await this.prisma.transaction(async ({ DiscordUser, User }) => {
        // Not when it has a user already, who would be left without it
        const { id } = orNotFound(
          await DiscordUser.where({ discordId, userId: null }).select('id').forUpdate().first()
        );
        const { id: userId } = await User.select('id').create(data);
        return orNotFound(
          await DiscordUser.where({ id }).select('discordId', 'userId').updateFirst({ userId })
        );
      });
    } catch (err) {
      if (!isTaken(err)) throw err;
      return { errors: { User: 'The username and/or email is already taken.' } };
    }
  }

  /**
   * Links to the account with the email that Discord verified. Anybody can register with an email
   * of somebody else, so whoever has the password has to be the same person. When they don't know
   * it, `reset` makes the account theirs alone.
   */
  async linkUserToDiscord(
    where: { username: string; email: string },
    discordId: string,
    { password, reset }: { password?: string; reset?: boolean }
  ): Promise<{ linked: boolean; needsPassword?: true }> {
    const user = await this.prisma.models.User.where(where)
      .where(({ discord, status }) => and(discord.none(), status.neq('BANNED')))
      .select('id', 'password')
      .first();
    if (!user) return { linked: false };
    if (user.password && !reset && !(await bcrypt.compare(password ?? '', user.password)))
      return { linked: false, needsPassword: true };

    try {
      return await this.prisma.transaction(async ({ DiscordUser, Session, User }) => {
        // Not when it has a user already, who would be left without it
        const unlinked = DiscordUser.where({ discordId, userId: null });
        if (!(await unlinked.updateAndCount({ userId: user.id }))) return { linked: false };
        if (reset) {
          await User.where({ id: user.id }).updateAndCount({ password: null });
          // After that, because `PrismaSessionStore` waits for it before it saves another one
          await Session.where(({ data }) =>
            data.like(`%"passport":{"user":{"id":${user.id}}}%`)
          ).deleteAndCount();
        }
        return { linked: true };
      });
    } catch (err) {
      if (!isTaken(err)) throw err;
      return { linked: false };
    }
  }

  /**
   * Which account has that email, unless they can't use it: it has another Discord, or is banned.
   */
  async findOneByEmail(
    email?: string
  ): Promise<{ existing: string; hasPassword: boolean } | { isEmailTaken: true } | null> {
    if (!email) return null;
    const user = await this.prisma.models.User.where({ email })
      .select('username', 'password', 'status')
      .include('discord', (discord) => discord.select('id'))
      .first();
    if (!user) return null;
    if (user.discord || user.status === 'BANNED') return { isEmailTaken: true };
    return { existing: user.username, hasPassword: user.password !== null };
  }

  async getCurrentUser(discordId: string, accessToken: string | null): Promise<Partial<User>> {
    let response: Response;
    let user: Partial<User>;
    try {
      response = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok && response.status !== 401) throw new Error(`Status ${response.status}`);
      user = await response.json().catch(() => null);
      if (response.ok && user?.id !== discordId) throw new Error('It is somebody else, or nobody');
    } catch (error) {
      this.logger.error(`Unable to get a user of Discord: ${messageOf(error)}`);
      throw new ServiceUnavailableException();
    }
    // It expired, or they removed our access to it
    if (response.status === 401) throw new ForbiddenException(LOG_IN_AGAIN);

    const {
      avatar,
      avatar_decoration,
      public_flags,
      flags,
      banner,
      banner_color,
      accent_color,
      locale,
      mfa_enabled,
      ...sanitized
    } = user;
    return sanitized;
  }
}
