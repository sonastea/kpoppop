import { anonymous, prefetchable, request, requestStatus, send } from 'utils/api';

export const submitMeme = (data: FormData) => send('POST', '/meme/submit', data);

const memes = prefetchable((cursor?: number) => request('POST', '/meme/posts', { cursor }));
export const { prefetch: prefetchMemes, load: fetchMemes } = memes;

const meme = prefetchable((id: number) => request('GET', `/meme/${id}`));
export const { prefetch: prefetchMeme, load: fetchMeme } = meme;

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
