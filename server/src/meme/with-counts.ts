import { PrismaService } from 'src/database/prisma.service';

/** Counts for these posts only, with one query for all comments and one for all likes. */
export const withCounts = async <T extends { id: number }>(
  { orm }: PrismaService,
  memes: readonly T[]
) => {
  const ids = memes.map(({ id }) => id);
  const [comments, likes] = await Promise.all([
    orm.Comment.where({ active: true })
      .where(({ memeId }) => memeId.in(ids))
      .groupBy('memeId')
      .aggregate(({ count }) => ({ count: count() })),
    orm.UserMemeLike.where(({ memeId }) => memeId.in(ids))
      .groupBy('memeId')
      .aggregate(({ count }) => ({ count: count() })),
  ]);
  const commentsOf = new Map(comments.map(({ memeId, count }) => [memeId, count]));
  const likesOf = new Map(likes.map(({ memeId, count }) => [memeId, count]));

  return memes.map((meme) => ({
    ...meme,
    _count: { comments: commentsOf.get(meme.id) ?? 0, likes: likesOf.get(meme.id) ?? 0 },
  }));
};
