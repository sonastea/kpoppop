import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { SessionUser, whereSessionUser } from '../auth/session-user';
import { PrismaService } from '../database/prisma.service';
import { visibleMemes } from '../meme/visible-memes';
import { withCounts } from '../meme/with-counts';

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

/** What is needed to message someone. */
const UserCardData = {
  id: true,
  username: true,
  displayname: true,
  photo: true,
  status: true,
} satisfies Prisma.UserSelect;

/** How many posts of a profile to send at a time. It fills rows of 2, 3 and 4. */
const PROFILE_MEMES = 24;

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

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async createUser(data: { username: string; password: string; email: string }) {
    const password = await bcrypt.hash(data.password, 10);
    try {
      return await this.prisma.user.create({
        data: { ...data, password },
        select: {
          id: true,
          createdAt: true,
          username: true,
          email: true,
          displayname: true,
          role: true,
          status: true,
        },
      });
    } catch (err) {
      if (err.code !== 'P2002') throw err;
      return { errors: { User: 'The username or email is already taken.' } };
    }
  }

  // Used for local serializer login
  async findOne(where: Prisma.UserWhereUniqueInput): Promise<Prisma.UserScalarWhereInput> {
    return this.prisma.user.findUnique({ where, select: UserProfileData });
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
    const user = await this.prisma.user.findUnique({
      where: data,
      select: { ...UserProfileData, socialMedias: { select: SocialMediaLinkData } },
    });

    if (user === null) {
      return {
        errors: {
          User: 'This user doesn’t exist',
        },
      };
    }

    // Selecting `_count` instead would count the posts and likes of every user first
    const [memes, total, likedMemes] = await Promise.all([
      this.getMemes(user.id),
      this.prisma.meme.count({ where: { ...visibleMemes, authorId: user.id } }),
      this.prisma.userMemeLike.count({ where: { userId: user.id } }),
    ]);
    return { ...user, memes, _count: { memes: total, likedMemes } };
  }

  /** The newest posts of a user, or the ones before another post. */
  async getMemes(authorId: number, before?: number) {
    const memes = await this.prisma.meme.findMany({
      where: { ...visibleMemes, authorId, id: { lt: before } },
      orderBy: { id: 'desc' },
      take: PROFILE_MEMES,
      select: { id: true, title: true, url: true },
    });
    return withCounts(this.prisma, memes);
  }

  async getUserCard(where: Prisma.UserWhereUniqueInput): Promise<any> {
    const user = await this.prisma.user.findUnique({
      where,
      select: UserCardData,
    });
    return user ?? { errors: { User: 'This user doesn’t exist' } };
  }

  /** The same ones that the chat server counts for each conversation. */
  async countUnreadMessages(user: SessionUser): Promise<number> {
    return this.prisma.message.count({
      where: {
        recipient: whereSessionUser(user),
        read: false,
        fromSelf: false,
        convId: { not: null },
      },
    });
  }

  /**
   * Like the conversations of the chat server, but only with the latest message of each. The site
   * asks for the ones before it with `getMessagesBefore` when somebody opens one.
   */
  async getRecentConversations(sessionUser: SessionUser): Promise<any[]> {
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
      // `take` would load every message first, and then leave out all but one
      this.prisma.$queryRaw<ChatMessage[]>`
        SELECT ${messageColumns}
        FROM unnest(${ids}::uuid[]) AS c(convid)
        CROSS JOIN LATERAL (
          SELECT * FROM "Message" WHERE "convId" = c.convid
          ORDER BY "createdAt" DESC, id DESC LIMIT 1
        ) m`,
      this.prisma.message.groupBy({
        by: ['convId'],
        where: { recipientId: user.id, read: false, fromSelf: false, convId: { in: ids } },
        _count: true,
      }),
    ]);

    const latestOf = new Map(messages.map((message) => [message.convid, message]));
    const unreadOf = new Map(unread.map(({ convId, _count }) => [convId, _count]));

    return conversations
      .filter(({ convid }) => latestOf.has(convid))
      .map(({ convid, users }) => {
        // Only you are in the one with notes to yourself
        const { showSeen, ...card } = users.find(({ id }) => id !== user.id) ?? users[0];
        return {
          ...card,
          convid,
          messages: [toSend(latestOf.get(convid), users)],
          unread: unreadOf.get(convid) ?? 0,
        };
      });
  }

  /**
   * The messages before another one, oldest first. There is nothing to return when that one doesn't
   * exist, or when it isn't in this conversation or the user isn't.
   */
  async getMessagesBefore(
    sessionUser: SessionUser,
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

  async getUserProfile(id: number): Promise<any> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { ...UserProfileData, showSeen: true, socialMedias: { select: SocialMediaLinkData } },
    });
  }

  async setShowSeen(sessionUser: SessionUser, showSeen: boolean): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({
      where: whereSessionUser(sessionUser),
      data: { showSeen },
    });
    return count > 0;
  }

  async updateProfile(id: number, data: Prisma.UserUpdateInput): Promise<any> {
    return this.updateUser({ id }, data, {
      ...UserProfileData,
      socialMedias: { select: SocialMediaLinkData },
    });
  }

  async addSocialMediaLink(data: Prisma.SocialMediaUncheckedCreateInput): Promise<any> {
    return this.prisma.socialMedia.create({ data, select: SocialMediaLinkData });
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

  async reportComment(data: Prisma.ReportCommentUncheckedCreateInput): Promise<void> {
    await this.prisma.reportComment.create({ data });
  }

  async reportUser(data: Prisma.ReportUserUncheckedCreateInput): Promise<void> {
    await this.prisma.reportUser.create({ data });
  }

  async updateUser(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: Prisma.UserSelect
  ): Promise<any> {
    return this.prisma.user.update({ where, data, select });
  }
}
