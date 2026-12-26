import { Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { DiscordUser as User } from 'passport-discord-auth';
import { CreateDiscordUser, CreateUser } from 'src/database/models';
import { PrismaService } from 'src/database/prisma.service';

@Injectable()
export class DiscordAuthService {
  constructor(private readonly prisma: PrismaService) {}

  async findOne(discordId: string) {
    const found = await this.prisma.orm.DiscordUser.where({ discordId })
      .select('discordId')
      .include('user', (user) => user.select('id', 'username', 'displayname', 'role', 'photo'))
      .first();
    return found && { discordId: found.discordId, ...found.user };
  }

  async findOneWithCredentials(discordId?: string) {
    // Somebody who didn't log in with Discord
    if (!discordId) return null;
    return this.prisma.orm.DiscordUser.where({ discordId })
      .select('discordId', 'accessToken')
      .include('user')
      .first();
  }

  async validateUser({
    discordId,
    ...tokens
  }: Pick<CreateDiscordUser, 'discordId' | 'accessToken' | 'refreshToken'>) {
    /*
     * create user if no user with the discordId exists
     * redirect to make a local account and link them
     */
    const { DiscordUser } = this.prisma.orm;
    const user = await DiscordUser.where({ discordId }).updateFirst(tokens);
    // Not with `upsert`, which would skip an id every time somebody logs in
    return user ?? (await DiscordUser.create({ discordId, ...tokens }));
  }

  async createLocalUserAndConnect(discordId: string, data: CreateUser) {
    try {
      const user = await this.prisma.orm.DiscordUser.where({ discordId })
        .select('discordId', 'userId')
        .updateFirst({ user: (user) => user.create(data) });
      console.log(user);
      return user;
    } catch (err) {
      console.log(err);
    }
  }

  /** The user is only linked to this one afterwards, also when it was to another before. */
  async linkUserToDiscord(
    { username, email }: { username?: string; email: string },
    discordId: string
  ) {
    try {
      return await this.prisma.db.transaction(async ({ orm }) => {
        const { User, DiscordUser } = orm.kpoppop;
        const user = await User.where({ email, ...(username !== undefined && { username }) })
          .select('id')
          .first();
        if (!user) return false;
        await DiscordUser.where({ userId: user.id }).updateAndCount({ userId: null });
        const linked = await DiscordUser.where({ discordId }).updateAndCount({ userId: user.id });
        return linked === 1;
      });
    } catch (err) {
      console.log(err);
      return false;
    }
  }

  async findOneByEmail(email?: string | null) {
    if (!email) return null;
    const user = await this.prisma.orm.User.where({ email })
      .select('username')
      .include('discord', (discord) => discord.select('id'))
      .first();
    if (user?.discord) return true;
    return user && { existing: user.username };
  }

  async isTaken({ username, email }: { username?: string; email?: string }): Promise<boolean> {
    if (username === undefined && email === undefined) return false;
    const user = await this.prisma.orm.User.where((user) =>
      or(
        ...(username === undefined ? [] : [user.username.eq(username)]),
        ...(email === undefined ? [] : [user.email.eq(email)])
      )
    )
      .select('id')
      .first();
    return user !== null;
  }

  async getCurrentUser(accessToken: string): Promise<User> {
    return await fetch('https://discord.com/api/v10/users/@me', {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Bearer ${accessToken}`,
      },
    })
      .then((response) => response.json())
      .then((data) => {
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
        } = data;
        return sanitized;
      });
  }

  async isInGuild(accessToken: string): Promise<boolean> {
    return await fetch('https://discord.com/api/v10/users/@me/guilds', {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Bearer ${accessToken}`,
      },
    })
      .then((response) => response.json())
      .then((data) => {
        if (data.some((guild: { id: string }) => guild.id === '933480163709181962')) return true;
        else return false;
      });
  }
}
