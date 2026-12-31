import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { Meme, Prisma } from '@prisma/client';
import { whereSessionUser } from '../auth/session-user';
import { UserProfileData } from '../user/user.service';
import { visibleMemes } from './visible-memes';

/** How many comments to send at a time. */
const COMMENTS = 30;

@Injectable()
export class MemeService {
  constructor(private prisma: PrismaService) {}

  async post(params: {
    where: Prisma.MemeWhereInput;
    select: Prisma.MemeSelect;
  }): Promise<any | null> {
    const { where, select } = params;
    return this.prisma.meme.findFirst({
      where,
      select,
    });
  }

  async posts(params: {
    skip?: number;
    take?: number;
    cursor?: Prisma.MemeWhereUniqueInput;
    where?: Prisma.MemeWhereInput;
    orderBy?: Prisma.MemeOrderByWithRelationInput | Prisma.MemeOrderByWithRelationInput[];
    select?: Prisma.MemeSelect;
  }): Promise<Meme[]> {
    const { skip, take, cursor, where, orderBy, select } = params;
    return this.prisma.meme.findMany({
      skip,
      take,
      cursor,
      where,
      orderBy,
      select,
    });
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

  async totalLikes(params: { where: Prisma.MemeWhereUniqueInput }) {
    const { id } = params.where;
    const likes = await this.prisma.userMemeLike.count({
      where: {
        memeId: id,
      },
    });

    return likes;
  }

  async likedMeme(memeId: number, user?: Parameters<typeof whereSessionUser>[0]): Promise<boolean> {
    const like = await this.prisma.userMemeLike.findFirst({
      where: { memeId, user: whereSessionUser(user) },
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

  async createMeme(data: Prisma.MemeUncheckedCreateInput, select?: Prisma.MemeSelect) {
    return this.prisma.meme.create({
      data,
      select,
    });
  }

  /** What a moderator decided. Showing doesn't work when its author removed it, that is up to them. */
  async setVisible(id: number, isVisible: boolean): Promise<Meme> {
    try {
      return await this.prisma.meme.update({
        where: { id, ...(isVisible && { removedAt: null }) },
        data: { active: isVisible, flagged: !isVisible },
      });
    } catch (error) {
      if (error.code !== 'P2025') throw error;
      const isRemoved = isVisible && (await this.prisma.meme.count({ where: { id } })) > 0;
      throw isRemoved
        ? new ConflictException(`Meme ${id} was removed by its author.`)
        : new NotFoundException(`Meme ${id} doesn’t exist anymore.`);
    }
  }

  async totalComments(memeId: number): Promise<number> {
    return this.prisma.comment.count({ where: { memeId, active: true } });
  }

  /**
   * The newest comments, or the ones before another comment. It doesn't have to be there anymore.
   * Selecting them with the post would load all of them first, `take` only applies after that.
   */
  async comments(memeId: number, before?: number) {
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

  async commentMeme(params: {
    data: Prisma.CommentUncheckedCreateInput;
    select: Prisma.CommentSelect;
  }): Promise<any> {
    const { data, select } = params;
    const comment = await this.prisma.comment.create({
      data,
      select,
    });
    return comment;
  }

  async toggleComment(id: number): Promise<any> {
    const [comment] = await this.prisma.$queryRaw<
      any[]
    >`update "Comment" SET "active" = not "active" WHERE "id" = ${id} returning "id", "active"`; // eslint-disable-line max-len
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

  async editComment(id: number, userId: number, text: string): Promise<any> {
    return this.prisma.comment.update({
      where: { id, userId },
      data: { text, edited: true },
      select: { id: true, text: true, updatedAt: true, edited: true },
    });
  }

  async removeMeme(memeId: number, author: Prisma.UserWhereInput): Promise<any> {
    await this.prisma.meme.update({
      where: { id: memeId, author },
      data: { active: false, removedAt: new Date() },
      select: { id: true },
    });
    return { memeId, success: true };
  }

  async reportMeme(params: { data: Prisma.ReportMemeUncheckedCreateInput }): Promise<any> {
    const { data } = params;
    const reported = await this.prisma.reportMeme.create({ data });
    return reported;
  }

  async toggleMeme(memeId: number): Promise<any> {
    const [meme] = await this.prisma.$queryRaw<any[]>`
      update "Meme" SET "active" = not "active"
      WHERE "id" = ${memeId} AND ("active" OR "removedAt" IS NULL) returning "id", "active"`;
    if (!meme) throw new NotFoundException('Post not found.');
    return meme;
  }
}
