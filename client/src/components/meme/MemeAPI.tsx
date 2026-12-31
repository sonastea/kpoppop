import { anonymous, prefetchable, request, requestStatus, send } from 'utils/api';
import type { CommentProps } from './InteractiveComments';

export const submitMeme = (data: FormData) => send('POST', '/meme/submit', data);

const memes = prefetchable((cursor?: number) => request('POST', '/meme/posts', { cursor }));
export const { prefetch: prefetchMemes, load: fetchMemes } = memes;

const meme = prefetchable((id: number) => request('GET', `/meme/${id}`));
export const { prefetch: prefetchMeme, load: fetchMeme } = meme;

/** The comments before the one with this id, newest first. Rejects when it doesn't work. */
export const fetchOlderComments = async (id: number, before: number): Promise<CommentProps[]> => {
  const { comments } = await request(
    'GET',
    `/meme/comment/${id}?before=${before}`,
    undefined,
    anonymous
  );
  if (!Array.isArray(comments)) throw new Error('Unable to load more comments');
  return comments;
};

export const fetchPopularMemes = () => request('GET', '/meme/popular', undefined, anonymous);

export const likeMeme = (id: number) => request('PUT', `/meme/like/${id}`);
export const unlikeMeme = (id: number) => request('DELETE', `/meme/like/${id}`);
export const removeMeme = (id: number) => request('PUT', `/meme/remove/${id}`);
export const hideMeme = (memeId?: string) => request('PUT', '/meme/hide_meme', { memeId });
export const showMeme = (memeId?: string) => request('PUT', '/meme/show_meme', { memeId });
export const reportMeme = (id: number, description: string) =>
  requestStatus('POST', '/meme/report', { id, description });

export const toggleMemeComment = (id: number) => request('PUT', `/meme/delete/${id}`);
export const deleteComment = (id: number) => request('DELETE', `/meme/delete/${id}`);
export const editComment = (comment: string, id: number) =>
  request('PUT', `/meme/edit/${id}`, { comment });
