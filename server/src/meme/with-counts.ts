import { PrismaService } from 'src/database/prisma.service';

/** Counts for these posts only. `_count` would count every comment and like on the site first. */
export const withCounts = async <T extends { id: number }>(prisma: PrismaService, memes: T[]) => {
  const where = { memeId: { in: memes.map(({ id }) => id) } };
  const [comments, likes] = await Promise.all([
    prisma.comment.groupBy({ by: ['memeId'], where: { ...where, active: true }, _count: true }),
    prisma.userMemeLike.groupBy({ by: ['memeId'], where, _count: true }),
  ]);
  const commentsOf = new Map(comments.map(({ memeId, _count }) => [memeId, _count]));
  const likesOf = new Map(likes.map(({ memeId, _count }) => [memeId, _count]));

  return memes.map((meme) => ({
    ...meme,
    _count: { comments: commentsOf.get(meme.id) ?? 0, likes: likesOf.get(meme.id) ?? 0 },
  }));
};
