import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { SessionUser, whereSessionUser } from '../auth/session-user';
import { PrismaService } from '../database/prisma.service';
import { isPrismaError } from '../errors';
import { UserProfileData } from '../user/user-select';

/** How many posts to send at first, and how many whenever somebody scrolls down. */
const FIRST_MEMES = 15;
const MORE_MEMES = 7;

/** How many posts of a profile to send at a time. It fills rows of 2, 3 and 4. */
const PROFILE_MEMES = 24;

/** How many comments to send at a time. */
const COMMENTS = 30;

/** The posts that everybody can see. */
const visibleMemes = { active: true, flagged: false } satisfies Prisma.MemeWhereInput;

@Injectable()
export class MemeService {
  constructor(private readonly prisma: PrismaService) {}

  /** The newest posts, or the ones before another post. */
  async newest(before?: number, visitor?: SessionUser) {
    const memes = await this.prisma.meme.findMany({
      // Not with `cursor`, which skips a post when the last one was hidden in the meantime
      where: { ...visibleMemes, id: { lt: before } },
      orderBy: { id: 'desc' },
      take: before === undefined ? FIRST_MEMES : MORE_MEMES,
      select: {
        author: { select: { username: true, photo: true } },
        active: true,
        authorId: true,
        id: true,
        title: true,
        url: true,
        width: true,
        height: true,
        createdAt: true,
        // Nobody has liked anything while logged out
        likes: visitor && {
          where: { user: whereSessionUser(visitor) },
          select: { userId: true },
        },
      },
    });
    return this.withCounts(memes.map((meme) => ({ ...meme, likes: meme.likes ?? [] })));
  }

  /** The newest posts of a user, or the ones before another post. */
  async byAuthor(authorId: number, before?: number) {
    const memes = await this.prisma.meme.findMany({
      where: { ...visibleMemes, authorId, id: { lt: before } },
      orderBy: { id: 'desc' },
      take: PROFILE_MEMES,
      select: { id: true, title: true, url: true },
    });
    return this.withCounts(memes);
  }

  countByAuthor(authorId: number): Promise<number> {
    return this.prisma.meme.count({ where: { ...visibleMemes, authorId } });
  }

  /** The most liked posts, and the newest ones first when they have as many likes. */
  async popular(take: number) {
    const totals = await this.prisma.memeLikeTotal.findMany({
      where: { likes: { gt: 0 }, meme: visibleMemes },
      orderBy: [{ likes: 'desc' }, { memeId: 'desc' }],
      take,
      select: { likes: true, meme: { select: { id: true, title: true, url: true } } },
    });
    return totals.map(({ meme, likes }) => ({ ...meme, likes }));
  }

  /** A post with its newest comments, `commentsBefore` has the others. Null when it's hidden. */
  async findOne(id: number, visitor?: SessionUser) {
    const [meme, comments] = await Promise.all([
      this.prisma.meme.findFirst({
        where: { id, ...visibleMemes },
        select: {
          author: { select: { id: true, username: true, photo: true } },
          id: true,
          title: true,
          url: true,
          width: true,
          height: true,
          createdAt: true,
          likes: visitor && { where: { user: whereSessionUser(visitor) }, select: { id: true } },
          // Kept up to date by the database, so there is no need to count them
          likeTotal: { select: { likes: true } },
          // Only for this post, as it's the only one with that id
          _count: { select: { comments: { where: { active: true } } } },
        },
      }),
      this.comments(id),
    ]);
    if (!meme) return null;

    const { likeTotal, _count, likes = [], ...post } = meme;
    return { ...post, likes, _count: { ..._count, likes: likeTotal?.likes ?? 0 }, comments };
  }

  /** What other sites show of a post. */
  findPreview(id: number) {
    return this.prisma.meme.findFirst({
      where: { id, ...visibleMemes },
      select: { id: true, title: true, url: true, author: { select: { username: true } } },
    });
  }

  async totalLikes(memeId: number): Promise<number> {
    const total = await this.prisma.memeLikeTotal.findUnique({
      where: { memeId },
      select: { likes: true },
    });
    return total?.likes ?? 0;
  }

  async likedMeme(memeId: number, visitor?: SessionUser): Promise<boolean> {
    if (!visitor) return false;
    const like = await this.prisma.userMemeLike.findFirst({
      where: { memeId, user: whereSessionUser(visitor) },
      select: { id: true },
    });
    return like !== null;
  }

  /** Liking it again changes nothing, like with a double click or in another tab. */
  async likeMeme(memeId: number, userId: number) {
    await this.prisma.userMemeLike.createMany({ data: { memeId, userId }, skipDuplicates: true });
    return { LikeMeme: true };
  }

  async unlikeMeme(memeId: number, userId: number) {
    const { count } = await this.prisma.userMemeLike.deleteMany({ where: { memeId, userId } });
    if (count > 0) return { UnlikeMeme: true };
    return { UnlikeMeme: { error: 'There was an error unliking this.' } };
  }

  createMeme(data: Prisma.MemeUncheckedCreateInput) {
    return this.prisma.meme.create({
      data,
      select: {
        author: { select: { username: true } },
        flagged: true,
        authorId: true,
        id: true,
        title: true,
        url: true,
      },
    });
  }

  /** What a moderator decided. Showing doesn't work when its author removed it, as it's theirs. */
  async setVisible(id: number, isVisible: boolean) {
    try {
      return await this.prisma.meme.update({
        where: { id, ...(isVisible && { removedAt: null }) },
        data: { active: isVisible, flagged: !isVisible },
      });
    } catch (error) {
      if (!isPrismaError(error, 'P2025')) throw error;
      const isRemoved = isVisible && (await this.prisma.meme.count({ where: { id } })) > 0;
      throw isRemoved
        ? new ConflictException(`Meme ${id} was removed by its author.`)
        : new NotFoundException(`Meme ${id} doesn’t exist anymore.`);
    }
  }

  async toggleMeme(id: number) {
    const [meme] = await this.prisma.$queryRaw<{ id: number; active: boolean }[]>`
      UPDATE "Meme" SET "active" = NOT "active"
      WHERE "id" = ${id} AND ("active" OR "removedAt" IS NULL)
      RETURNING "id", "active"`;
    if (!meme) throw new NotFoundException('Post not found.');
    return meme;
  }

  async removeMeme(memeId: number, authorId: number) {
    await this.prisma.meme.update({
      where: { id: memeId, authorId },
      data: { active: false, removedAt: new Date() },
      select: { id: true },
    });
    return { memeId, success: true };
  }

  async reportMeme(data: Prisma.ReportMemeUncheckedCreateInput): Promise<void> {
    await this.prisma.reportMeme.create({ data, select: { id: true } });
  }

  totalComments(memeId: number): Promise<number> {
    return this.prisma.comment.count({ where: { memeId, active: true } });
  }

  /** The comments before another one, which doesn't have to be there anymore. */
  async commentsBefore(memeId: number, before?: number) {
    const [meme, comments] = await Promise.all([
      this.prisma.meme.findFirst({ where: { id: memeId, ...visibleMemes }, select: { id: true } }),
      this.comments(memeId, before),
    ]);
    if (!meme) throw new NotFoundException('Post not found.');
    return comments;
  }

  commentMeme(data: Prisma.CommentUncheckedCreateInput) {
    return this.prisma.comment.create({
      data,
      select: {
        id: true,
        text: true,
        createdAt: true,
        updatedAt: true,
        user: { select: UserProfileData },
      },
    });
  }

  async toggleComment(id: number) {
    const [comment] = await this.prisma.$queryRaw<{ id: number; active: boolean }[]>`
      UPDATE "Comment" SET "active" = NOT "active" WHERE "id" = ${id} RETURNING "id", "active"`;
    if (!comment) throw new NotFoundException('Comment not found.');
    return comment;
  }

  /** Only hides it when somebody reported it, because the report is about what it says. */
  async deleteComment(id: number, userId: number): Promise<{ id: number }> {
    const { count } = await this.prisma.comment.deleteMany({
      where: { id, userId, ReportComment: { none: {} } },
    });
    if (count > 0) return { id };
    return this.prisma.comment.update({
      where: { id, userId },
      data: { active: false },
      select: { id: true },
    });
  }

  editComment(id: number, userId: number, text: string) {
    return this.prisma.comment.update({
      where: { id, userId },
      data: { text, edited: true },
      select: { id: true, text: true, updatedAt: true, edited: true },
    });
  }

  /** Selecting them with the post would load all of them first, `take` only applies after that. */
  private comments(memeId: number, before?: number) {
    return this.prisma.comment.findMany({
      where: { memeId, active: true, id: { lt: before } },
      orderBy: { id: 'desc' },
      take: COMMENTS,
      select: {
        id: true,
        text: true,
        createdAt: true,
        updatedAt: true,
        edited: true,
        user: { select: UserProfileData },
      },
    });
  }

  /**
   * Adds how many comments and likes each of these posts has. Selecting `_count` for more than one
   * post would count every comment on the site first.
   */
  private async withCounts<T extends { id: number }>(memes: T[]) {
    const memeId = { in: memes.map(({ id }) => id) };
    const [comments, likes] = await Promise.all([
      this.prisma.comment.groupBy({
        by: ['memeId'],
        where: { memeId, active: true },
        _count: true,
      }),
      this.prisma.memeLikeTotal.findMany({ where: { memeId } }),
    ]);
    const commentsOf = new Map(comments.map(({ memeId, _count }) => [memeId, _count]));
    const likesOf = new Map(likes.map(({ memeId, likes }) => [memeId, likes]));

    return memes.map((meme) => ({
      ...meme,
      _count: { comments: commentsOf.get(meme.id) ?? 0, likes: likesOf.get(meme.id) ?? 0 },
    }));
  }
}
