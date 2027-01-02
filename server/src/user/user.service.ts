import { Injectable, Logger } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService, type Role } from '../database/prisma.service';
import { isTaken, messageOf, orNotFound } from '../errors';
import { InboxesService } from '../inboxes/inboxes.service';
import { MemeService } from '../meme/meme.service';
import type { Models } from '../prisma/contract.d';
import {
  ModeratedUserData,
  SocialMediaLinkData,
  UserCardData,
  UserProfileData,
} from './user-select';

/** How many older messages to send at a time. Fewer tell the client that there are no more. */
const OLDER_MESSAGES = 50;

const NOT_FOUND = { errors: { User: 'This user doesn’t exist' } };

/** What finds one user. It has to be right about both, when both are there. */
export type UserKey = { id: number; username?: string } | { id?: undefined; username: string };

const MessageData = [
  'id',
  'convId',
  'recipientId',
  'userId',
  'content',
  'createdAt',
  'fromSelf',
  'read',
] as const;

type Message = Pick<Models.kpoppop_Message, (typeof MessageData)[number]>;

/**
 * The database has a bigint, which can't be sent as JSON. Nobody can see what was seen when one of
 * the users in the conversation turned that off, the chat server does the same.
 */
const toSend = (message: Message, users: { showSeen: boolean }[]) => ({
  id: Number(message.id),
  convid: message.convId,
  to: message.recipientId,
  from: message.userId,
  content: message.content,
  createdAt: message.createdAt,
  fromSelf: message.fromSelf,
  read: message.read && users.every(({ showSeen }) => showSeen),
});

type ChatMessage = ReturnType<typeof toSend>;
type UserStatus = Models.kpoppop_User['status'];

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
      return await this.prisma.models.User.select(
        'id',
        'createdAt',
        'username',
        'email',
        'displayname',
        'role',
        'status'
      ).create({ ...data, password });
    } catch (err) {
      if (!isTaken(err)) throw err;
      return { errors: { User: 'The username or email is already taken.' } };
    }
  }

  private by({ id, username }: UserKey) {
    const { User } = this.prisma.models;
    if (id === undefined) return User.where({ username });
    return User.where(username === undefined ? { id } : { id, username });
  }

  findOne(key: UserKey) {
    return this.by(key)
      .select(...UserProfileData)
      .first();
  }

  /** With the hash of their password, to log in. */
  findOneWithCredentials(key: UserKey) {
    return this.by(key)
      .select('id', 'username', 'password', 'displayname', 'role', 'status')
      .first();
  }

  /** What their profile shows, with their newest posts. */
  async getUser(username: string) {
    const user = await this.by({ username })
      .select(...UserProfileData)
      .include('socialMedias', (links) => links.select(...SocialMediaLinkData))
      .first();
    if (!user) return NOT_FOUND;

    const [memes, total, { likedMemes }] = await Promise.all([
      this.memeService.byAuthor(user.id),
      this.memeService.countByAuthor(user.id),
      this.prisma.models.UserMemeLike.where({ userId: user.id }).aggregate((likes) => ({
        likedMemes: likes.count(),
      })),
    ]);
    return { ...user, memes, _count: { memes: total, likedMemes } };
  }

  async getUserCard(key: UserKey) {
    const user = await this.by(key)
      .select(...UserCardData)
      .first();
    return user ?? NOT_FOUND;
  }

  /** The ones that others sent to them, in every conversation. */
  private unreadBy(recipientId: number) {
    return this.prisma.models.Message.where({ recipientId, read: false, fromSelf: false });
  }

  /** The same ones that the chat server counts for each conversation. */
  async countUnreadMessages(recipientId: number): Promise<number> {
    const { total } = await this.unreadBy(recipientId)
      .where(({ convId }) => convId.isNotNull())
      .aggregate((messages) => ({ total: messages.count() }));
    return total;
  }

  /**
   * Like the conversations of the chat server, but only with the latest message of each. The site
   * asks for the ones before it with `getMessagesBefore` when somebody opens one.
   */
  async getRecentConversations(userId: number) {
    const conversations = await this.prisma.models.Conversation.where(({ users }) =>
      users.some({ id: userId })
    )
      .select('convid')
      .include('users', (users) => users.select(...UserCardData, 'showSeen'))
      .include('messages', (messages) =>
        messages
          .orderBy([({ createdAt }) => createdAt.desc(), ({ id }) => id.desc()])
          .limit(1)
          .select(...MessageData)
      )
      .all();
    const ids = conversations.map(({ convid }) => convid);
    const unread = await this.unreadBy(userId)
      .where(({ convId }) => convId.in(ids))
      .groupBy('convId')
      .aggregate((messages) => ({ total: messages.count() }));
    const unreadOf = new Map(unread.map(({ convId, total }) => [convId, total]));

    return conversations.flatMap(({ convid, users, messages: [latest] }) => {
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
    const found = await this.prisma.models.Message.where({ id: BigInt(before), convId: convid })
      .where((message) => message.convid.some(({ users }) => users.some({ id: userId })))
      .select('id')
      .include('convid', (conversation) =>
        conversation.select('convid').include('users', (users) => users.select('showSeen'))
      )
      .first();
    if (!found?.convid) return;
    const { users } = found.convid;

    // Many can have the same time, so that isn't enough to continue from. Not with `cursor`, which
    // has a `Date`: that is less precise than the time in the database.
    const { columns } = this.prisma.tables.Message;
    const messages = await this.prisma.query(
      this.prisma.sql`
        SELECT * FROM "kpoppop"."Message" m
        WHERE m."convId" = ${convid}::uuid AND (m."createdAt", m.id) < (
          SELECT "createdAt", id FROM "kpoppop"."Message"
          WHERE id = ${found.id} AND "convId" = ${convid}::uuid
        )
        ORDER BY m."createdAt" DESC, m.id DESC LIMIT ${OLDER_MESSAGES}`
        .returnsRow({
          id: columns.id,
          convId: columns.convId,
          recipientId: columns.recipientId,
          userId: columns.userId,
          content: columns.content,
          createdAt: columns.createdAt,
          fromSelf: columns.fromSelf,
          read: columns.read,
        })
        .build()
    );
    return messages.reverse().map((message) => toSend(message, users));
  }

  getUserProfile(id: number) {
    return this.by({ id })
      .select(...UserProfileData, 'showSeen')
      .include('socialMedias', (links) => links.select(...SocialMediaLinkData))
      .first();
  }

  async setShowSeen(id: number, showSeen: boolean): Promise<boolean> {
    const count = await this.by({ id }).updateAndCount({ showSeen });
    await this.forgetInboxesWith(id);
    return count > 0;
  }

  /** What is undefined stays as it is. */
  async updateProfile(
    id: number,
    data: { displayname?: string | null; banner?: string; photo?: string }
  ) {
    const user = await this.by({ id })
      .select(...UserProfileData)
      .include('socialMedias', (links) => links.select(...SocialMediaLinkData))
      .updateFirst(data);
    await this.forgetInboxesWith(id);
    return orNotFound(user);
  }

  /**
   * Their own inbox, and of everyone they have a conversation with. Those have their name, their
   * photo and what was seen.
   */
  private async forgetInboxesWith(userId: number) {
    try {
      const users = await this.prisma.models.User.where(({ Conversation }) =>
        Conversation.some((conversation) => conversation.users.some({ id: userId }))
      )
        .select('id')
        .all();
      await this.inboxes.forget(users.map(({ id }) => id));
    } catch (error) {
      // What they changed is saved
      this.logger.error(`Unable to find who has an inbox with a user: ${messageOf(error)}`);
    }
  }

  addSocialMediaLink(data: { title?: string | null; url: string; userId: number }) {
    return this.prisma.models.SocialMedia.select(...SocialMediaLinkData).create(data);
  }

  /** False when it doesn't exist, or belongs to someone else. */
  async deleteSocialMediaLink(uuid: string, userId: number): Promise<boolean> {
    const count = await this.prisma.models.SocialMedia.where({ uuid, userId }).deleteAndCount();
    return count > 0;
  }

  async reportComment(data: {
    commentId: number;
    description: string;
    reporterId: number;
  }): Promise<void> {
    await this.prisma.models.ReportComment.select('id').create(data);
  }

  async reportUser(data: {
    userId: number;
    username: string;
    description: string;
    reporterId: number;
  }): Promise<void> {
    await this.prisma.models.ReportUser.select('id').create(data);
  }

  async updateUser(key: UserKey, data: { role: Role } | { status: UserStatus }) {
    return orNotFound(
      await this.by(key)
        .select(...ModeratedUserData)
        .updateFirst(data)
    );
  }
}
