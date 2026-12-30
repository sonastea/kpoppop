import { Injectable } from '@nestjs/common';
import { Prisma, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { whereSessionUser } from '../auth/session-user';
import { PrismaService } from '../database/prisma.service';
import { withCounts } from '../meme/with-counts';
import { RegisterUserData } from './user.controller';

export const UserProfileData: Prisma.UserSelect = {
  id: true,
  username: true,
  createdAt: true,
  displayname: true,
  role: true,
  banner: true,
  photo: true,
  status: true,
};

const SocialMediaLinkData: Prisma.SocialMediaSelect = {
  uuid: true,
  title: true,
  url: true,
};

const ReportUserData: Prisma.ReportUserSelect = {
  id: true,
  userId: true,
  username: true,
  description: true,
};

/** What is needed to message someone. */
const UserCardData = {
  id: true,
  username: true,
  displayname: true,
  photo: true,
  status: true,
} satisfies Prisma.UserSelect;

/** Enough to fill the screen. */
const RECENT_MESSAGES = 30;

/** How many older messages to send at a time. Fewer tell the client that there are no more. */
const OLDER_MESSAGES = 50;

type ChatMessage = {
  id: number;
  convid: string;
  to: number;
  from: number;
  content: string;
  createdAt: Date;
  fromSelf: boolean;
  read: boolean;
};

const messageColumns = Prisma.sql`m.id, m."convId"::text AS convid, m."recipientId" AS "to",
  m."userId" AS "from", m.content, m."createdAt", m."fromSelf", m.read`;

/**
 * The database has a bigint, which can't be sent as JSON. Nobody can see what was seen when one of
 * the users in the conversation turned that off, the chat server does the same.
 */
const toSend = (message: ChatMessage, users: { showSeen: boolean }[]): ChatMessage => ({
  ...message,
  id: Number(message.id),
  read: message.read && users.every(({ showSeen }) => showSeen),
});

const visibleMemes: Prisma.MemeWhereInput = { active: true, flagged: false };

type UserIdentifier = {
  id?: number;
  discordId?: string;
};

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async createUser(data: Prisma.UserCreateInput): Promise<User | RegisterUserData> {
    data.password = bcrypt.hashSync(data.password, 10);

    try {
      const user = await this.prisma.user.create({
        data,
      });
      // User object received contains all fields that
      // we must sanitize before sending back to the user.
      const { updatedAt, emailVerified, refreshtoken, password, banner, photo, ...strippedUser } =
        user;
      return strippedUser;
    } catch (err) {
      if (err.code === 'P2002') {
        console.log('The username or email is already taken.');
        return {
          errors: {
            User: 'The username or email is already taken.',
          },
        };
      }
    }
  }

  // Used for local serializer login
  async findOne(data: Prisma.UserWhereUniqueInput): Promise<Prisma.UserScalarWhereInput> {
    try {
      const user = await this.prisma.user.findUnique({
        where: data,
        select: {
          ...UserProfileData,
        },
      });
      return user;
    } catch (err) {
      console.log(err);
    }
  }

  // Used for logging in to check password hash
  async findOneWithCredentials(data: Prisma.UserWhereUniqueInput): Promise<Prisma.UserWhereInput> {
    const user = await this.prisma.user.findUnique({
      where: data,
      select: {
        id: true,
        username: true,
        password: true,
        displayname: true,
        role: true,
        status: true,
      },
    });
    return user;
  }

  // Find any live sessions with given sid - Sesssions cleanup every 2 hours
  async findOneSid(where: Prisma.SessionWhereUniqueInput): Promise<boolean> {
    const session = await this.prisma.session.findUnique({
      where,
    });
    if (session) return true;
    else return false;
  }

  // Required information for profile display
  async getUser(data: Prisma.UserWhereUniqueInput): Promise<any> {
    try {
      const user = await this.prisma.user.findUnique({
        where: data,
        select: {
          ...UserProfileData,

          memes: {
            orderBy: {
              id: 'desc',
            },
            select: {
              id: true,
              title: true,
              url: true,
            },
            where: visibleMemes,
          },

          socialMedias: {
            select: {
              uuid: true,
              title: true,
              url: true,
            },
          },
        },
      });

      if (user === null) {
        return {
          errors: {
            User: 'This user doesn’t exist',
          },
        };
      }

      // Selecting `_count` instead would count the posts and likes of every user first
      const [likedMemes, memes] = await Promise.all([
        this.prisma.userMemeLike.count({ where: { userId: user.id } }),
        withCounts(this.prisma, user.memes),
      ]);
      return { ...user, memes, _count: { memes: user.memes.length, likedMemes } };
    } catch (e) {
      console.log(e.code);
    }
  }

  async getUserCard(where: Prisma.UserWhereUniqueInput): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where,
      select: UserCardData,
    });
    return user ?? { errors: { User: 'This user doesn’t exist' } };
  }

  /** The same ones that the chat server counts for each conversation. */
  async countUnreadMessages(user: { id?: number; discordId?: string }): Promise<number> {
    return this.prisma.message.count({
      where: {
        recipient: whereSessionUser(user),
        read: false,
        fromSelf: false,
        convId: { not: null },
      },
    });
  }

  /** Like the conversations of the chat server, but only with the latest messages of each. */
  async getRecentConversations(sessionUser: UserIdentifier): Promise<any[]> {
    const user = await this.prisma.user.findFirst({
      where: whereSessionUser(sessionUser),
      select: { id: true },
    });
    if (!user) return [];

    const conversations = await this.prisma.conversation.findMany({
      where: { users: { some: { id: user.id } } },
      select: { convid: true, users: { select: { ...UserCardData, showSeen: true } } },
    });
    const ids = conversations.map(({ convid }) => convid);
    const [messages, unread] = await Promise.all([
      // `take` would load every message first, and then leave most of them out
      this.prisma.$queryRaw<ChatMessage[]>`
        SELECT ${messageColumns}
        FROM unnest(${ids}::uuid[]) AS c(convid)
        CROSS JOIN LATERAL (
          SELECT * FROM "Message" WHERE "convId" = c.convid
          ORDER BY "createdAt" DESC, id DESC LIMIT ${RECENT_MESSAGES}
        ) m
        ORDER BY m."createdAt", m.id`,
      this.prisma.message.groupBy({
        by: ['convId'],
        where: { recipientId: user.id, read: false, fromSelf: false, convId: { in: ids } },
        _count: true,
      }),
    ]);

    const messagesOf = new Map<string, ChatMessage[]>(ids.map((id) => [id, []]));
    for (const message of messages) messagesOf.get(message.convid).push(message);
    const unreadOf = new Map(unread.map(({ convId, _count }) => [convId, _count]));

    return conversations
      .map(({ convid, users }) => {
        // Only you are in the one with notes to yourself
        const { showSeen, ...card } = users.find(({ id }) => id !== user.id) ?? users[0];
        return {
          ...card,
          convid,
          messages: messagesOf.get(convid).map((message) => toSend(message, users)),
          unread: unreadOf.get(convid) ?? 0,
        };
      })
      .filter(({ messages }) => messages.length > 0);
  }

  /**
   * The messages before another one, oldest first. There is nothing to return when that one doesn't
   * exist, or when it isn't in this conversation or the user isn't.
   */
  async getMessagesBefore(
    sessionUser: UserIdentifier,
    convid: string,
    before: number
  ): Promise<ChatMessage[] | undefined> {
    const found = await this.prisma.message.findFirst({
      where: {
        id: before,
        convId: convid,
        convid: { users: { some: whereSessionUser(sessionUser) } },
      },
      select: { id: true, convid: { select: { users: { select: { showSeen: true } } } } },
    });
    if (!found) return;

    // Many can have the same time, so that isn't enough to continue from
    const messages = await this.prisma.$queryRaw<ChatMessage[]>`
      SELECT ${messageColumns} FROM "Message" m
      WHERE m."convId" = ${convid}::uuid AND (m."createdAt", m.id) < (
        SELECT "createdAt", id FROM "Message"
        WHERE id = ${found.id} AND "convId" = ${convid}::uuid
      )
      ORDER BY m."createdAt" DESC, m.id DESC LIMIT ${OLDER_MESSAGES}`;
    return messages.reverse().map((message) => toSend(message, found.convid.users));
  }

  async getUserProfile(where: UserIdentifier): Promise<any> {
    if (where.id) {
      return await this.prisma.user.findUnique({
        where: { id: where.id },
        select: {
          ...UserProfileData,
          showSeen: true,

          socialMedias: {
            select: {
              ...SocialMediaLinkData,
            },
          },
        },
      });
    } else {
      const discordUser = await this.prisma.discordUser.findUnique({
        where: { discordId: where.discordId },
        select: {
          user: {
            select: {
              ...UserProfileData,
              showSeen: true,

              socialMedias: {
                select: {
                  ...SocialMediaLinkData,
                },
              },
            },
          },
        },
      });
      return discordUser.user;
    }
  }

  async setShowSeen(sessionUser: UserIdentifier, showSeen: boolean): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: whereSessionUser(sessionUser),
      data: { showSeen },
    });
    return count > 0;
  }

  async updateProfile(where: UserIdentifier, data: Prisma.UserUpdateInput): Promise<any> {
    if (where.id) {
      return await this.prisma.user.update({
        where: { id: where.id },
        data,
        select: {
          ...UserProfileData,

          socialMedias: {
            select: {
              ...SocialMediaLinkData,
            },
          },
        },
      });
    } else {
      const user = await this.prisma.discordUser.update({
        where: { discordId: where.discordId },
        data: {
          user: {
            update: data,
          },
        },
        select: {
          user: {
            select: {
              ...UserProfileData,

              socialMedias: {
                select: {
                  ...SocialMediaLinkData,
                },
              },
            },
          },
        },
      });
      return user;
    }
  }

  async addSocialMediaLink(data: Prisma.SocialMediaCreateInput): Promise<any> {
    const socialLink = await this.prisma.socialMedia.create({
      data,
      select: { ...SocialMediaLinkData },
    });
    return socialLink;
  }

  async deleteSocialMediaLink(where: Prisma.SocialMediaWhereUniqueInput): Promise<boolean> {
    try {
      await this.prisma.socialMedia.delete({ where });
      return true;
    } catch (err) {
      // Doesn't exist or belongs to someone else
      if (err.code === 'P2025') return false;
      throw err;
    }
  }

  async reportComment(data: Prisma.ReportCommentCreateInput): Promise<any> {
    const reported = await this.prisma.reportComment.create({
      data,
      select: {
        id: true,
        comment: {
          select: {
            user: {
              select: {
                username: true,
              },
            },
          },
        },
      },
    });
    return reported;
  }

  async reportUser(data: Prisma.ReportUserCreateInput): Promise<any> {
    const reported = await this.prisma.reportUser.create({
      data,
      select: { ...ReportUserData },
    });
    return reported;
  }

  async modUser(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: Prisma.UserSelect
  ): Promise<any> {
    const moddedUser = await this.prisma.user.update({
      where,
      data,
      select,
    });
    return moddedUser;
  }

  async unmodUser(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: Prisma.UserSelect
  ): Promise<any> {
    const unmoddedUser = await this.prisma.user.update({
      where,
      data,
      select,
    });
    return unmoddedUser;
  }

  async banUser(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: Prisma.UserSelect
  ): Promise<any> {
    const bannedUser = await this.prisma.user.update({
      where,
      data,
      select,
    });
    return bannedUser;
  }

  async unbanUser(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: Prisma.UserSelect
  ): Promise<any> {
    const unbannedUser = await this.prisma.user.update({
      where,
      data,
      select,
    });
    return unbannedUser;
  }
}
