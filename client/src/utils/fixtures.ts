import type { CommentProps } from 'components/meme/InteractiveComments';

/** What Nest sends when a guard rejects the request, e.g. the session has expired. */
export const forbidden = { statusCode: 403, message: 'Forbidden resource', error: 'Forbidden' };

export const comment: CommentProps = {
  id: 5,
  text: 'Nice heart',
  createdAt: '2024-01-02T00:00:00.000Z',
  updatedAt: '2024-01-02T00:00:00.000Z',
  edited: false,
  user: {
    id: 421,
    username: 'korra',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2023-01-01T00:00:00.000Z',
  },
};

export const meme = {
  author: { id: 420, username: 'quora' },
  active: true,
  authorId: 420,
  id: 80085,
  title: 'What is a Korean heart?',
  url: 'https://ik.imagekit.io/kpoppop/heart',
  createdAt: '2024-01-01T00:00:00.000Z',
  likes: [] as { id: number }[],
  _count: { comments: 1, likes: 1 },
  comments: [comment],
};
