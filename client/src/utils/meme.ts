/** Link to a post. The title is only there to be readable, the id is what finds the post. */
export const memePath = (id: number, title: string) =>
  `/meme/${id}/${encodeURIComponent(title.replace(/ /g, '_'))}`;

export const isVideo = (url: string) => /\.mp4$/i.test(url.split(/[?#]/)[0]);

/** Resized and cropped by ImageKit. */
export const squareThumbnail = (url: string, size: number) => `${url}?tr=w-${size},h-${size}`;
