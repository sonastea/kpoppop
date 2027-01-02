import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, type CreateInput } from '@prisma/orm-postgres/orm-client';
import { SessionUser, whereSessionUser } from '../auth/session-user';
import { PrismaService } from '../database/prisma.service';
import { orNotFound } from '../errors';
import type { Contract } from '../prisma/contract.d';
import { UserProfileData } from '../user/user-select';

/** How many posts to send at first, and how many whenever somebody scrolls down. */
const FIRST_MEMES = 15;
const MORE_MEMES = 7;

/** How many posts of a profile to send at a time. It fills rows of 2, 3 and 4. */
const PROFILE_MEMES = 24;

/** How many comments to send at a time. */
const COMMENTS = 30;

/** The posts that everybody can see. */
const visibleMemes = { active: true, flagged: false };

@Injectable()
export class MemeService {
  constructor(private readonly prisma: PrismaService) {}

  /** The newest posts, or the ones before another post. */
  async newest(before?: number, visitor?: SessionUser) {
    const newest = this.prisma.models.Meme.where(visibleMemes)
      .with((memes) => before !== undefined && memes.where(({ id }) => id.lt(before)))
      .orderBy(({ id }) => id.desc())
      .limit(before === undefined ? FIRST_MEMES : MORE_MEMES)
      .select('active', 'authorId', 'id', 'title', 'url', 'width', 'height', 'createdAt')
      .include('author', (author) => author.select('username', 'photo'));
    // Nobody has liked anything while logged out
    if (!visitor)
      return this.withCounts((await newest.all()).map((meme) => ({ ...meme, likes: [] })));

    const isVisitor = whereSessionUser(visitor);
    const memes = await newest
      .include('likes', (likes) => likes.where(({ user }) => user.some(isVisitor)).select('userId'))
      .all();
    return this.withCounts(memes);
  }

  /** The newest posts of a user, or the ones before another post. */
  async byAuthor(authorId: number, before?: number) {
    const memes = await this.prisma.models.Meme.where({ ...visibleMemes, authorId })
      .with((memes) => before !== undefined && memes.where(({ id }) => id.lt(before)))
      .orderBy(({ id }) => id.desc())
      .limit(PROFILE_MEMES)
      .select('id', 'title', 'url')
      .all();
    return this.withCounts(memes);
  }

  async countByAuthor(authorId: number): Promise<number> {
    const { total } = await this.prisma.models.Meme.where({ ...visibleMemes, authorId }).aggregate(
      (memes) => ({ total: memes.count() })
    );
    return total;
  }

  /** The most liked posts, and the newest ones first when they have as many likes. */
  async popular(take: number) {
    const totals = await this.prisma.models.MemeLikeTotal.where(({ likes, meme }) =>
      and(likes.gt(0), meme.some(visibleMemes))
    )
      .orderBy([({ likes }) => likes.desc(), ({ memeId }) => memeId.desc()])
      .limit(take)
      .select('likes')
      .include('meme', (meme) => meme.select('id', 'title', 'url'))
      .all();
    return totals.map(({ meme, likes }) => ({ ...meme, likes }));
  }

  /** A post with its newest comments, `commentsBefore` has the others. Null when it's hidden. */
  async findOne(id: number, visitor?: SessionUser) {
    const isVisitor = whereSessionUser(visitor);
    const [meme, comments] = await Promise.all([
      this.prisma.models.Meme.where({ id, ...visibleMemes })
        .select('id', 'title', 'url', 'width', 'height', 'createdAt')
        .include('author', (author) => author.select('id', 'username', 'photo'))
        .include('likes', (likes) => likes.where(({ user }) => user.some(isVisitor)).select('id'))
        // Kept up to date by the database, so there is no need to count them
        .include('likeTotal', (total) => total.select('likes'))
        .include('comments', (comments) => comments.where({ active: true }).count())
        .first(),
      this.comments(id),
    ]);
    if (!meme) return null;

    const { likeTotal, comments: total, ...post } = meme;
    return { ...post, _count: { comments: total, likes: likeTotal?.likes ?? 0 }, comments };
  }

  /** What other sites show of a post. */
  async findPreview(id: number) {
    const meme = await this.prisma.models.Meme.where({ id, ...visibleMemes })
      .select('id', 'title', 'url')
      .include('author', (author) => author.select('username'))
      .first();
    // It always has one, which the types of Prisma don't know
    return meme && { ...meme, author: meme.author! };
  }

  async totalLikes(memeId: number): Promise<number> {
    const total = await this.prisma.models.MemeLikeTotal.select('likes').first({ memeId });
    return total?.likes ?? 0;
  }

  async likedMeme(memeId: number, visitor?: SessionUser): Promise<boolean> {
    if (!visitor) return false;
    const like = await this.prisma.models.UserMemeLike.where({ memeId })
      .where(({ user }) => user.some(whereSessionUser(visitor)))
      .select('id')
      .first();
    return like !== null;
  }

  /** Liking it again changes nothing, like with a double click or in another tab. */
  async likeMeme(memeId: number, userId: number) {
    await this.prisma.models.UserMemeLike.createAndCount([{ memeId, userId }], {
      onConflict: 'skip',
    });
    return { LikeMeme: true };
  }

  async unlikeMeme(memeId: number, userId: number) {
    const count = await this.prisma.models.UserMemeLike.where({ memeId, userId }).deleteAndCount();
    if (count > 0) return { UnlikeMeme: true };
    return { UnlikeMeme: { error: 'There was an error unliking this.' } };
  }

  createMeme(data: CreateInput<Contract, 'Meme', 'kpoppop'>) {
    return this.prisma.models.Meme.select('flagged', 'authorId', 'id', 'title', 'url')
      .include('author', (author) => author.select('username'))
      .create(data);
  }

  /** What a moderator decided. Showing doesn't work when its author removed it, as it's theirs. */
  async setVisible(id: number, isVisible: boolean) {
    const { Meme } = this.prisma.models;
    const meme = await Meme.where(isVisible ? { id, removedAt: null } : { id }).updateFirst({
      active: isVisible,
      flagged: !isVisible,
    });
    if (meme) return meme;
    const isRemoved = isVisible && (await Meme.select('id').first({ id })) !== null;
    throw isRemoved
      ? new ConflictException(`Meme ${id} was removed by its author.`)
      : new NotFoundException(`Meme ${id} doesn’t exist anymore.`);
  }

  async toggleMeme(id: number) {
    const { columns } = this.prisma.tables.Meme;
    const [meme] = await this.prisma.query(
      this.prisma.sql`
        UPDATE "kpoppop"."Meme" SET "active" = NOT "active"
        WHERE "id" = ${id} AND ("active" OR "removedAt" IS NULL)
        RETURNING "id", "active"`
        .returnsRow({ id: columns.id, active: columns.active })
        .build()
    );
    if (!meme) throw new NotFoundException('Post not found.');
    return meme;
  }

  async removeMeme(memeId: number, authorId: number) {
    orNotFound(
      await this.prisma.models.Meme.where({ id: memeId, authorId })
        .select('id')
        .updateFirst({ active: false, removedAt: new Date() })
    );
    return { memeId, success: true };
  }

  async reportMeme(data: {
    description: string;
    memeId: number;
    reporterId: number;
  }): Promise<void> {
    await this.prisma.models.ReportMeme.select('id').create(data);
  }

  async totalComments(memeId: number): Promise<number> {
    const { total } = await this.prisma.models.Comment.where({ memeId, active: true }).aggregate(
      (comments) => ({ total: comments.count() })
    );
    return total;
  }

  /** The comments before another one, which doesn't have to be there anymore. */
  async commentsBefore(memeId: number, before?: number) {
    const [meme, comments] = await Promise.all([
      this.prisma.models.Meme.where({ id: memeId, ...visibleMemes })
        .select('id')
        .first(),
      this.comments(memeId, before),
    ]);
    if (!meme) throw new NotFoundException('Post not found.');
    return comments;
  }

  commentMeme(data: { text: string; memeId: number; userId: number }) {
    return this.prisma.models.Comment.select('id', 'text', 'createdAt', 'updatedAt')
      .include('user', (user) => user.select(...UserProfileData))
      .create(data);
  }

  async toggleComment(id: number) {
    const { columns } = this.prisma.tables.Comment;
    const [comment] = await this.prisma.query(
      this.prisma.sql`
        UPDATE "kpoppop"."Comment" SET "active" = NOT "active"
        WHERE "id" = ${id} RETURNING "id", "active"`
        .returnsRow({ id: columns.id, active: columns.active })
        .build()
    );
    if (!comment) throw new NotFoundException('Comment not found.');
    return comment;
  }

  /** Only hides it when somebody reported it, because the report is about what it says. */
  async deleteComment(id: number, userId: number): Promise<{ id: number }> {
    const own = this.prisma.models.Comment.where({ id, userId });
    const count = await own.where(({ ReportComment }) => ReportComment.none()).deleteAndCount();
    if (count > 0) return { id };
    return orNotFound(await own.select('id').updateFirst({ active: false }));
  }

  async editComment(id: number, userId: number, text: string) {
    return orNotFound(
      await this.prisma.models.Comment.where({ id, userId })
        .select('id', 'text', 'updatedAt', 'edited')
        .updateFirst({ text, edited: true })
    );
  }

  /** The newest comments of a post, or the ones before another comment. */
  private async comments(memeId: number, before?: number) {
    return this.prisma.models.Comment.where({ memeId, active: true })
      .with((comments) => before !== undefined && comments.where(({ id }) => id.lt(before)))
      .orderBy(({ id }) => id.desc())
      .limit(COMMENTS)
      .select('id', 'text', 'createdAt', 'updatedAt', 'edited')
      .include('user', (user) => user.select(...UserProfileData))
      .all();
  }

  /** Adds how many comments and likes each of these posts has. */
  private async withCounts<T extends { id: number }>(memes: T[]) {
    const ids = memes.map(({ id }) => id);
    const [comments, likes] = await Promise.all([
      this.prisma.models.Comment.where({ active: true })
        .where(({ memeId }) => memeId.in(ids))
        .groupBy('memeId')
        .aggregate((comments) => ({ total: comments.count() })),
      this.prisma.models.MemeLikeTotal.where(({ memeId }) => memeId.in(ids)).all(),
    ]);
    const commentsOf = new Map(comments.map(({ memeId, total }) => [memeId, total]));
    const likesOf = new Map(likes.map(({ memeId, likes }) => [memeId, likes]));

    return memes.map((meme) => ({
      ...meme,
      _count: { comments: commentsOf.get(meme.id) ?? 0, likes: likesOf.get(meme.id) ?? 0 },
    }));
  }
}
