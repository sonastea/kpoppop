import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DiscordUser as User } from 'passport-discord-auth';
import { Prisma } from '@prisma/client';
import { PrismaService } from 'src/database/prisma.service';

const LOG_IN_AGAIN = 'Log in with Discord again.';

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
  async validateUser(data: { discordId: string; accessToken: string; refreshToken: string }) {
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
      if (err.code !== 'P2002') throw err;
      return { errors: { User: 'The username and/or email is already taken.' } };
    }
  }

  /** Whether that worked, which it doesn't when there is no such user. */
  async linkUserToDiscord(where: Prisma.UserWhereUniqueInput, discordId: string): Promise<boolean> {
    try {
      await this.prisma.user.update({
        where,
        data: { discord: { connect: { discordId } } },
        select: { id: true },
      });
      return true;
    } catch (err) {
      if (err.code !== 'P2025') throw err;
      return false;
    }
  }

  /** True when that user has a Discord account, otherwise who they are. */
  async findOneByEmail(email?: string | null): Promise<true | { existing: string } | null> {
    // Not every account of Discord has one
    if (!email) return null;
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { username: true, discord: { select: { id: true } } },
    });
    if (!user) return null;
    return user.discord ? true : { existing: user.username };
  }

  async getCurrentUser(accessToken: string): Promise<Partial<User>> {
    let response: Response;
    try {
      response = await fetch('https://discord.com/api/v10/users/@me', {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok && response.status !== 401) throw new Error(`Status ${response.status}`);
    } catch (error) {
      this.logger.error(`Unable to get a user of Discord: ${error.message}`);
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
    } = await response.json();
    return sanitized;
  }
}
