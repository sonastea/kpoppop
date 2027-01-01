import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DiscordUser as User } from 'passport-discord-auth';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from 'src/database/prisma.service';
import { isPrismaError, messageOf } from 'src/errors';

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

  async findOne(where: Prisma.DiscordUserWhereUniqueInput) {
    const found = await this.prisma.discordUser.findUnique({
      where,
      select: {
        discordId: true,
        user: {
          select: {
            id: true,
            username: true,
            displayname: true,
            role: true,
            photo: true,
          },
        },
      },
    });
    return found && { discordId: found.discordId, ...found.user };
  }

  async findOneWithCredentials(discordId: string) {
    const account = await this.prisma.discordUser.findUnique({
      where: { discordId },
      select: { accessToken: true, user: { select: { id: true } } },
    });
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
    const { discordId } = data;
    return this.prisma.discordUser.upsert({ where: { discordId }, create: data, update: data });
  }

  async createLocalUserAndConnect(data: { username: string; email: string }, discordId: string) {
    try {
      return await this.prisma.discordUser.update({
        // Not when it has a user already, who would be left without it
        where: { discordId, user: null },
        data: { user: { create: data } },
        select: { discordId: true, userId: true },
      });
    } catch (err) {
      if (!isPrismaError(err, 'P2002')) throw err;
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
    const user = await this.prisma.user.findUnique({
      where: { ...where, discord: null, status: { not: 'BANNED' } },
      select: { id: true, password: true },
    });
    if (!user) return { linked: false };
    if (user.password && !reset && !(await bcrypt.compare(password ?? '', user.password)))
      return { linked: false, needsPassword: true };

    try {
      await this.prisma.$transaction([
        // Not when it has a user already, who would be left without it
        this.prisma.discordUser.update({
          where: { discordId, user: null },
          data: { userId: user.id },
        }),
        ...(reset
          ? [
              this.prisma.user.update({ where: { id: user.id }, data: { password: null } }),
              // After that, because `PrismaSessionStore` waits for it before it saves another one
              this.prisma.session.deleteMany({
                where: { data: { contains: `"passport":{"user":{"id":${user.id}}}` } },
              }),
            ]
          : []),
      ]);
    } catch (err) {
      if (!isPrismaError(err, 'P2025', 'P2002')) throw err;
      return { linked: false };
    }
    return { linked: true };
  }

  /**
   * Which account has that email, unless they can't use it: it has another Discord, or is banned.
   */
  async findOneByEmail(
    email?: string
  ): Promise<{ existing: string; hasPassword: boolean } | { isEmailTaken: true } | null> {
    if (!email) return null;
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { username: true, password: true, status: true, discord: { select: { id: true } } },
    });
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
