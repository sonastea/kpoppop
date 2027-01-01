import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../database/prisma.service';
import { isPrismaError, messageOf } from '../errors';
import { InboxesService } from '../inboxes/inboxes.service';
import { MemeService } from '../meme/meme.service';
import { SocialMediaLinkData, UserCardData, UserProfileData } from './user-select';

/** How many older messages to send at a time. Fewer tell the client that there are no more. */
const OLDER_MESSAGES = 50;

const NOT_FOUND = { errors: { User: 'This user doesn’t exist' } };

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
  private readonly logger = new Logger(UserService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly memeService: MemeService,
    private readonly inboxes: InboxesService
  ) {}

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
      if (!isPrismaError(err, 'P2002')) throw err;
      return { errors: { User: 'The username or email is already taken.' } };
    }
  }

  findOne(where: Prisma.UserWhereUniqueInput) {
    return this.prisma.user.findUnique({ where, select: UserProfileData });
  }

  /** With the hash of their password, to log in. */
  findOneWithCredentials(where: Prisma.UserWhereUniqueInput) {
    return this.prisma.user.findUnique({
      where,
      select: {
        id: true,
        username: true,
        password: true,
        displayname: true,
        role: true,
        status: true,
      },
    });
  }

  /** What their profile shows, with their newest posts. */
  async getUser(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { ...UserProfileData, socialMedias: { select: SocialMediaLinkData } },
    });
    if (!user) return NOT_FOUND;

    // Selecting `_count` instead would count the posts and likes of every user first
    const [memes, total, likedMemes] = await Promise.all([
      this.memeService.byAuthor(user.id),
      this.memeService.countByAuthor(user.id),
      this.prisma.userMemeLike.count({ where: { userId: user.id } }),
    ]);
    return { ...user, memes, _count: { memes: total, likedMemes } };
  }

  async getUserCard(where: Prisma.UserWhereUniqueInput) {
    const user = await this.prisma.user.findUnique({
      where,
      select: UserCardData,
    });
    return user ?? NOT_FOUND;
  }

  /** The same ones that the chat server counts for each conversation. */
  countUnreadMessages(recipientId: number): Promise<number> {
    return this.prisma.message.count({
      where: { recipientId, read: false, fromSelf: false, convId: { not: null } },
    });
  }

  /**
   * Like the conversations of the chat server, but only with the latest message of each. The site
   * asks for the ones before it with `getMessagesBefore` when somebody opens one.
   */
  async getRecentConversations(userId: number) {
    const conversations = await this.prisma.conversation.findMany({
      where: { users: { some: { id: userId } } },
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
        where: { recipientId: userId, read: false, fromSelf: false, convId: { in: ids } },
        _count: true,
      }),
    ]);

    const latestOf = new Map(messages.map((message) => [message.convid, message]));
    const unreadOf = new Map(unread.map(({ convId, _count }) => [convId, _count]));

    return conversations.flatMap(({ convid, users }) => {
      const latest = latestOf.get(convid);
      if (!latest) return [];
      // Only you are in the one with notes to yourself
      const { showSeen: _, ...card } = users.find(({ id }) => id !== userId) ?? users[0];
      const messages = [toSend(latest, users)];
      return [{ ...card, convid, messages, unread: unreadOf.get(convid) ?? 0 }];
    });
  }

  /**
   * The messages before another one, oldest first. There is nothing to return when that one doesn't
   * exist, or when it isn't in this conversation or the user isn't.
   */
  async getMessagesBefore(
    userId: number,
    convid: string,
    before: number
  ): Promise<ChatMessage[] | undefined> {
    const found = await this.prisma.message.findFirst({
      where: {
        id: before,
        convId: convid,
        convid: { users: { some: { id: userId } } },
      },
      select: { id: true, convid: { select: { users: { select: { showSeen: true } } } } },
    });
    if (!found?.convid) return;
    const { users } = found.convid;

    // Many can have the same time, so that isn't enough to continue from
    const messages = await this.prisma.$queryRaw<ChatMessage[]>`
      SELECT ${messageColumns} FROM "Message" m
      WHERE m."convId" = ${convid}::uuid AND (m."createdAt", m.id) < (
        SELECT "createdAt", id FROM "Message"
        WHERE id = ${found.id} AND "convId" = ${convid}::uuid
      )
      ORDER BY m."createdAt" DESC, m.id DESC LIMIT ${OLDER_MESSAGES}`;
    return messages.reverse().map((message) => toSend(message, users));
  }

  getUserProfile(id: number) {
    return this.prisma.user.findUnique({
      where: { id },
      select: { ...UserProfileData, showSeen: true, socialMedias: { select: SocialMediaLinkData } },
    });
  }

  async setShowSeen(id: number, showSeen: boolean): Promise<boolean> {
    const { count } = await this.prisma.user.updateMany({ where: { id }, data: { showSeen } });
    await this.forgetInboxesWith(id);
    return count > 0;
  }

  async updateProfile(id: number, data: Prisma.UserUpdateInput) {
    const user = await this.updateUser({ id }, data, {
      ...UserProfileData,
      socialMedias: { select: SocialMediaLinkData },
    });
    await this.forgetInboxesWith(id);
    return user;
  }

  /**
   * Their own inbox, and of everyone they have a conversation with. Those have their name, their
   * photo and what was seen.
   */
  private async forgetInboxesWith(userId: number) {
    try {
      const users = await this.prisma.user.findMany({
        where: { Conversation: { some: { users: { some: { id: userId } } } } },
        select: { id: true },
      });
      await this.inboxes.forget(users.map(({ id }) => id));
    } catch (error) {
      // What they changed is saved
      this.logger.error(`Unable to find who has an inbox with a user: ${messageOf(error)}`);
    }
  }

  addSocialMediaLink(data: Prisma.SocialMediaUncheckedCreateInput) {
    return this.prisma.socialMedia.create({ data, select: SocialMediaLinkData });
  }

  /** False when it doesn't exist, or belongs to someone else. */
  async deleteSocialMediaLink(uuid: string, userId: number): Promise<boolean> {
    const { count } = await this.prisma.socialMedia.deleteMany({ where: { uuid, userId } });
    return count > 0;
  }

  async reportComment(data: Prisma.ReportCommentUncheckedCreateInput): Promise<void> {
    await this.prisma.reportComment.create({ data, select: { id: true } });
  }

  async reportUser(data: Prisma.ReportUserUncheckedCreateInput): Promise<void> {
    await this.prisma.reportUser.create({ data, select: { id: true } });
  }

  updateUser<T extends Prisma.UserSelect>(
    where: Prisma.UserWhereUniqueInput,
    data: Prisma.UserUpdateInput,
    select: T
  ) {
    return this.prisma.user.update({ where, data, select });
  }
}
