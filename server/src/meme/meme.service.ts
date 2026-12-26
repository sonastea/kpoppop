import { Injectable } from '@nestjs/common';
import { SessionUser, whereSessionUser } from '../auth/session-user';
import {
  CreateComment,
  CreateMeme,
  CreateReportMeme,
  Meme,
  orThrow,
  UpdateMeme,
} from '../database/models';
import { PrismaService } from '../database/prisma.service';
import { USER_PROFILE } from '../user/user.service';
import { withCounts } from './with-counts';

/** Posts that everyone can see. */
const VISIBLE = { active: true, flagged: false };

@Injectable()
export class MemeService {
  constructor(private prisma: PrismaService) {}

  async preview(id: number) {
    return this.prisma.orm.Meme.where({ ...VISIBLE, id })
      .select('id', 'title', 'url')
      .include('author', (author) => author.select('username'))
      .first();
  }

  async post(id: number, sessionUser?: SessionUser) {
    const meme = await this.prisma.orm.Meme.where({ ...VISIBLE, id })
      .select('id', 'title', 'url', 'createdAt')
      .include('author', (author) => author.select('id', 'username', 'photo'))
      .include('likes', (likes) =>
        likes.where((like) => like.user.some(whereSessionUser(sessionUser))).select('id')
      )
      .include('comments', (comments) =>
        comments
          .where({ active: true })
          .orderBy((comment) => comment.createdAt.desc())
          .select('id', 'text', 'createdAt', 'updatedAt', 'edited')
          .include('user', (user) => user.select(...USER_PROFILE))
      )
      .first();
    return meme && (await withCounts(this.prisma, [meme]))[0];
  }

  /** From new to old, starting after the post with the id `before`, also when that is hidden. */
  async posts(params: { take: number; before?: number; sessionUser?: SessionUser }) {
    const { take, before, sessionUser } = params;
    const memes = await this.prisma.orm.Meme.where(VISIBLE)
      .select('id', 'title', 'url', 'createdAt', 'active', 'authorId')
      .include('author', (author) => author.select('username', 'photo'))
      .include('likes', (likes) =>
        likes.where((like) => like.user.some(whereSessionUser(sessionUser))).select('userId')
      )
      .with((query) => before !== undefined && query.where((meme) => meme.id.lt(before)))
      .orderBy((meme) => meme.id.desc())
      .limit(take)
      .all();
    return withCounts(this.prisma, memes);
  }

  /** The most liked posts, and the newest ones first when they have as many likes. */
  async popular(take: number) {
    const { db } = this.prisma;
    const { id, title, url } = db.sql.kpoppop.Meme.columns;
    return db.query(
      db.raw.sql`
        SELECT m.id, m.title, m.url, count(*)::int AS likes
        FROM "kpoppop"."UserMemeLike" l JOIN "kpoppop"."Meme" m ON m.id = l."memeId"
        WHERE m.active AND NOT m.flagged
        GROUP BY m.id
        ORDER BY count(*) DESC, m.id DESC
        LIMIT ${take}`
        .returnsRow({ id, title, url, likes: 'pg/int4@1' })
        .build()
    );
  }

  async totalLikes(memeId: number): Promise<number> {
    const { total } = await this.prisma.orm.UserMemeLike.where({ memeId }).aggregate(
      ({ count }) => ({ total: count() })
    );
    return total;
  }

  async likedMeme(memeId: number, sessionUser?: SessionUser): Promise<boolean> {
    const like = await this.prisma.orm.UserMemeLike.where({ memeId })
      .where((like) => like.user.some(whereSessionUser(sessionUser)))
      .select('id')
      .first();
    return like !== null;
  }

  async likeMeme(memeId: number, userId: number) {
    await this.prisma.orm.UserMemeLike.create({ memeId, userId });
    return { LikeMeme: true };
  }

  async unlikeMeme(memeId: number, userId: number) {
    const error = { UnlikeMeme: { error: 'There was an error unliking this.' } };
    try {
      const like = await this.prisma.orm.UserMemeLike.where({ memeId, userId })
        .select('id')
        .deleteFirst();
      return like ? { UnlikeMeme: true } : error;
    } catch {
      return error;
    }
  }

  async createMeme(data: CreateMeme) {
    return this.prisma.orm.Meme.select('id', 'title', 'url', 'flagged', 'authorId')
      .include('author', (author) => author.select('username'))
      .create(data);
  }

  async updateMeme(id: number, data: UpdateMeme): Promise<Meme> {
    return orThrow(await this.prisma.orm.Meme.where({ id }).updateFirst(data));
  }

  async totalComments(memeId: number): Promise<number> {
    orThrow(await this.prisma.orm.Meme.where({ id: memeId }).select('id').first());
    const { total } = await this.prisma.orm.Comment.where({ memeId, active: true }).aggregate(
      ({ count }) => ({ total: count() })
    );
    return total;
  }

  async comments(memeId: number) {
    const meme = await this.prisma.orm.Meme.where({ id: memeId }).select('id').first();
    if (!meme) return null;
    const comments = await this.prisma.orm.Comment.where({ memeId, active: true })
      .orderBy((comment) => comment.createdAt.desc())
      .select('id', 'text', 'createdAt', 'updatedAt', 'edited')
      .include('user', (user) => user.select(...USER_PROFILE))
      .all();
    return { comments };
  }

  async commentMeme(data: CreateComment) {
    return this.prisma.orm.Comment.select('id', 'text', 'createdAt', 'updatedAt')
      .include('user', (user) => user.select(...USER_PROFILE))
      .create(data);
  }

  async toggleComment(commentId: number) {
    if (Number.isNaN(commentId)) return;
    const { db } = this.prisma;
    const { id, active } = db.sql.kpoppop.Comment.columns;
    const [comment] = await db.query(
      db.raw.sql`
        UPDATE "kpoppop"."Comment" SET active = NOT active WHERE id = ${commentId}
        RETURNING id, active`
        .returnsRow({ id, active })
        .build()
    );
    return comment;
  }

  /** Only works for the author. */
  async deleteComment(id: number, userId: number) {
    orThrow(await this.prisma.orm.Comment.where({ id, userId }).select('id').deleteFirst());
    return { id: userId };
  }

  /** Only works for the author. */
  async editComment(id: number, userId: number, text: string) {
    return orThrow(
      await this.prisma.orm.Comment.where({ id, userId })
        .select('id', 'text', 'updatedAt', 'edited')
        .updateFirst({ text, edited: true })
    );
  }

  /** Only works for the author. */
  async removeMeme(id: number, sessionUser: SessionUser) {
    const meme = await this.prisma.orm.Meme.where({ id })
      .where((meme) => meme.author.some(whereSessionUser(sessionUser)))
      .select('id')
      .updateFirst({ active: false });
    return { memeId: orThrow(meme).id, success: true };
  }

  async reportMeme(data: CreateReportMeme) {
    return this.prisma.orm.ReportMeme.create(data);
  }

  async toggleMeme(memeId: number) {
    if (Number.isNaN(memeId)) return;
    const { db } = this.prisma;
    const { id, active } = db.sql.kpoppop.Meme.columns;
    const [meme] = await db.query(
      db.raw.sql`
        UPDATE "kpoppop"."Meme" SET active = NOT active WHERE id = ${memeId}
        RETURNING id, active`
        .returnsRow({ id, active })
        .build()
    );
    return meme;
  }
}
