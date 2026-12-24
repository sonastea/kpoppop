import { create } from 'zustand';

type Likes = Record<number, { liked: boolean; likes: number }>;

/**
 * The latest likes that are known, by the id of the post. They're kept apart from the posts because
 * the API can respond after leaving the page, or after coming back to it.
 */
const useLikes = create<Likes>(() => ({}));

type RequestedPost = { id: number; likes: unknown[]; _count: { likes: number } };

/** For posts that were just requested. */
export const rememberLikes = (posts: RequestedPost[]) =>
  useLikes.setState(
    Object.fromEntries(
      posts.map(({ id, likes, _count }) => [id, { liked: likes.length > 0, likes: _count.likes }])
    )
  );

export default useLikes;
