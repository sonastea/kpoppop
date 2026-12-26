import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { SessionUser, whereSessionUser } from '../auth/session-user';
import {
  CreateReportComment,
  CreateReportUser,
  CreateSocialMedia,
  isUniqueViolation,
  orThrow,
  UpdateUser,
} from '../database/models';
import { PrismaService } from '../database/prisma.service';
import { withCounts } from '../meme/with-counts';
import { RegisterUserData } from './user.controller';

export const USER_PROFILE = [
  'id',
  'username',
  'createdAt',
  'displayname',
  'role',
  'banner',
  'photo',
  'status',
] as const;

const SOCIAL_LINK = ['uuid', 'title', 'url'] as const;

/** What is needed to message someone. */
const USER_CARD = ['id', 'username', 'displayname', 'photo', 'status'] as const;

/** Enough to fill the screen. */
const RECENT_MESSAGES = 30;

/** How many older messages to send at a time. Fewer tell the client that there are no more. */
const OLDER_MESSAGES = 50;

type ChatMessage = {
  id: number;
  convid: string | null;
  to: number;
  from: number;
  content: string;
  createdAt: Date;
  fromSelf: boolean;
  read: boolean;
};

const toChatMessage = (message: {
  id: number;
  convId: string | null;
  recipientId: number;
  userId: number;
  content: string;
  createdAt: Date;
  fromSelf: boolean;
  read: boolean;
}): ChatMessage => ({
  id: message.id,
  convid: message.convId,
  to: message.recipientId,
  from: message.userId,
  content: message.content,
  createdAt: message.createdAt,
  fromSelf: message.fromSelf,
  read: message.read,
});

/** Finds one user. Needs at least one of these. */
export type UserKey = { id?: number; username?: string };

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  private userWith({ id, username }: UserKey) {
    // Without values this would match everyone
    if (id === undefined && username === undefined) throw new Error('Needs an id or username.');
    return this.prisma.orm.User.where({
      ...(id !== undefined && { id }),
      ...(username !== undefined && { username }),
    });
  }

  async createUser(data: {
    username: string;
    email: string;
    password: string;
  }): Promise<RegisterUserData> {
    const password = bcrypt.hashSync(data.password, 10);

    try {
      // Not everything, because it's sent back to the user
      return await this.prisma.orm.User.select(
        'id',
        'createdAt',
        'username',
        'email',
        'displayname',
        'role',
        'status'
      ).create({ ...data, password });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      console.log('The username or email is already taken.');
      return {
        errors: {
          User: 'The username or email is already taken.',
        },
      };
    }
  }

  // Used for local serializer login
  async findOne(key: UserKey) {
    try {
      return await this.userWith(key)
        .select(...USER_PROFILE)
        .first();
    } catch (err) {
      console.log(err);
      return null;
    }
  }

  // Used for logging in to check password hash
  async findOneWithCredentials(username: string) {
    return this.prisma.orm.User.where({ username })
      .select('id', 'username', 'password', 'displayname', 'role', 'status')
      .first();
  }

  // Find any live sessions with given sid - Sesssions cleanup every 2 hours
  async findOneSid(sid: string): Promise<boolean> {
    const session = await this.prisma.orm.Session.where({ sid }).select('id').first();
    return session !== null;
  }

  // Required information for profile display
  async getUser(username: string) {
    const user = await this.prisma.orm.User.where({ username })
      .select(...USER_PROFILE)
      .include('memes', (memes) =>
        memes
          .where({ active: true, flagged: false })
          .orderBy((meme) => meme.id.desc())
          .select('id', 'title', 'url')
      )
      .include('socialMedias', (links) => links.select(...SOCIAL_LINK))
      .first();
    if (user === null) {
      return {
        errors: {
          User: 'This user doesn’t exist',
        },
      };
    }

    const [{ likedMemes }, memes] = await Promise.all([
      this.prisma.orm.UserMemeLike.where({ userId: user.id }).aggregate(({ count }) => ({
        likedMemes: count(),
      })),
      withCounts(this.prisma, user.memes),
    ]);
    return { ...user, memes, _count: { memes: user.memes.length, likedMemes } };
  }

  async getUserCard(key: UserKey) {
    const user = await this.userWith(key)
      .select(...USER_CARD)
      .first();
    return user ?? { errors: { User: 'This user doesn’t exist' } };
  }

  /** The same ones that the chat server counts for each conversation. */
  async countUnreadMessages(user: SessionUser): Promise<number> {
    const { unread } = await this.prisma.orm.Message.where({ read: false, fromSelf: false })
      .where((message) => message.convId.isNotNull())
      .where((message) => message.recipient.some(whereSessionUser(user)))
      .aggregate(({ count }) => ({ unread: count() }));
    return unread;
  }

  /** What a raw query for messages returns, see `toChatMessage`. */
  private get messageRow() {
    const { convId, recipientId, userId, content, createdAt, fromSelf, read } =
      this.prisma.db.sql.kpoppop.Message.columns;
    // The database has a bigint, which can't be sent as JSON
    const id = 'pg/int8number@1' as const;
    return { id, convId, recipientId, userId, content, createdAt, fromSelf, read };
  }

  /** Like the conversations of the chat server, but only with the latest messages of each. */
  async getRecentConversations(sessionUser: SessionUser) {
    const { db, orm } = this.prisma;
    const user = await orm.User.where(whereSessionUser(sessionUser)).select('id').first();
    if (!user) return [];

    const conversations = await orm.Conversation.where(({ users }) => users.some({ id: user.id }))
      .select('convid')
      .include('users', (users) => users.select(...USER_CARD))
      .all();
    const ids = conversations.map(({ convid }) => convid);
    const [messages, unread] = await Promise.all([
      // `limit` would number every message first, and then leave most of them out
      db.query(
        db.raw.sql`
          SELECT m.*
          FROM unnest(${`{${ids.join()}}`}::uuid[]) AS c(convid)
          CROSS JOIN LATERAL (
            SELECT * FROM "kpoppop"."Message" WHERE "convId" = c.convid
            ORDER BY "createdAt" DESC, id DESC LIMIT ${RECENT_MESSAGES}
          ) m
          ORDER BY m."createdAt", m.id`
          .returnsRow(this.messageRow)
          .build()
      ),
      orm.Message.where({ recipientId: user.id, read: false, fromSelf: false })
        .where(({ convId }) => convId.in(ids))
        .groupBy('convId')
        .aggregate(({ count }) => ({ count: count() })),
    ]);

    const messagesOf = new Map<string | null, ChatMessage[]>(ids.map((id) => [id, []]));
    for (const message of messages) messagesOf.get(message.convId)?.push(toChatMessage(message));
    const unreadOf = new Map(unread.map(({ convId, count }) => [convId, count]));

    return conversations
      .map(({ convid, users }) => ({
        // Only you are in the one with notes to yourself
        ...(users.find(({ id }) => id !== user.id) ?? users[0]),
        convid,
        messages: messagesOf.get(convid) ?? [],
        unread: unreadOf.get(convid) ?? 0,
      }))
      .filter(({ messages }) => messages.length > 0);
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
    const { db, orm } = this.prisma;
    const found = await orm.Message.where({ id: BigInt(before), convId: convid })
      .where((message) =>
        message.convid.some(({ users }) => users.some(whereSessionUser(sessionUser)))
      )
      .select('id')
      .first();
    if (!found) return;

    // Many can have the same time, so that isn't enough to continue from. The database also has it
    // more precisely than a Date, so `cursor` could skip some.
    const messages = await db.query(
      db.raw.sql`
        SELECT m.* FROM "kpoppop"."Message" m
        WHERE m."convId" = ${convid}::uuid AND (m."createdAt", m.id) < (
          SELECT "createdAt", id FROM "kpoppop"."Message"
          WHERE id = ${found.id} AND "convId" = ${convid}::uuid
        )
        ORDER BY m."createdAt" DESC, m.id DESC LIMIT ${OLDER_MESSAGES}`
        .returnsRow(this.messageRow)
        .build()
    );
    return messages.map(toChatMessage).reverse();
  }

  async getUserProfile(sessionUser: SessionUser) {
    return this.prisma.orm.User.where(whereSessionUser(sessionUser))
      .select(...USER_PROFILE)
      .include('socialMedias', (links) => links.select(...SOCIAL_LINK))
      .first();
  }

  async updateProfile(sessionUser: SessionUser, data: UpdateUser) {
    const user = await this.prisma.orm.User.where(whereSessionUser(sessionUser))
      .select(...USER_PROFILE)
      .include('socialMedias', (links) => links.select(...SOCIAL_LINK))
      .updateFirst(data);
    // Somebody who is still registering with Discord doesn't have anything to change yet
    const isEmpty = Object.values(data).every((value) => value === undefined);
    return isEmpty ? user : orThrow(user);
  }

  async addSocialMediaLink(data: CreateSocialMedia) {
    return this.prisma.orm.SocialMedia.select(...SOCIAL_LINK).create(data);
  }

  /** Doesn't do anything when it doesn't exist or belongs to someone else. */
  async deleteSocialMediaLink(uuid: string, sessionUser: SessionUser): Promise<boolean> {
    if (uuid === null) throw new Error('Needs the uuid of a link.');
    const deleted = await this.prisma.orm.SocialMedia.where({ uuid })
      .where(({ user }) => user.some(whereSessionUser(sessionUser)))
      .select('id')
      .deleteFirst();
    return deleted !== null;
  }

  async reportComment(data: CreateReportComment) {
    return this.prisma.orm.ReportComment.select('id').create(data);
  }

  async reportUser(data: CreateReportUser) {
    return this.prisma.orm.ReportUser.select('id', 'username').create(data);
  }

  /** For moderating them. */
  async updateUser(key: UserKey, data: Pick<UpdateUser, 'role' | 'status'>) {
    return orThrow(await this.userWith(key).select('id', 'username', 'status').updateFirst(data));
  }
}
