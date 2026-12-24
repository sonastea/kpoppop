/** Link to a post. The title is only there to be readable, the id is what finds the post. */
export const memePath = (id: number, title: string) =>
  `/meme/${id}/${encodeURIComponent(title.replace(/ /g, '_'))}`;

export const isVideo = (url: string) => /\.mp4$/i.test(url.split(/[?#]/)[0]);

const IMAGEKIT = 'https://ik.imagekit.io/qxhlbjhesx/';
// ImageKit serves the files in here too. This only has the originals, which can be several MB.
const STORAGE = 'https://images.kpoppop.com/';

/** An image that was picked but not uploaded yet, see useDataUrl. */
export const isDataUrl = (url: string) => url.startsWith('data:');

/**
 * Has ImageKit resize an image, and crop it when there's a height. Images that are already smaller
 * stay as they are: enlarging them doesn't add detail, but made some GIFs 8 times the download.
 */
export const resized = (url: string, width: number, height?: number) => {
  if (isDataUrl(url)) return url;
  const crop = height ? `,h-${height},c-maintain_ratio_no_enlarge` : ',c-at_max';
  return `${url.replace(STORAGE, IMAGEKIT)}?tr=w-${width}${crop}`;
};

/** Small enough to be there almost at once. */
export const PREVIEW_WIDTH = 64;

/**
 * How wide an image or a video is compared to its height, so that it can have its space before it
 * has downloaded. Undefined when finding out takes longer than `patience`.
 */
export const mediaRatio = (url: string, patience = 250) =>
  new Promise<number | undefined>((resolve) => {
    const preview = isVideo(url) ? videoPoster(url, PREVIEW_WIDTH) : resized(url, PREVIEW_WIDTH);
    if (!preview) {
      resolve(undefined);
      return;
    }
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth / image.naturalHeight || undefined);
    image.onerror = () => resolve(undefined);
    setTimeout(() => resolve(undefined), patience);
    image.src = preview;
  });

/** The first frame of a video, if it isn't hosted elsewhere. */
export const videoPoster = (url: string, width = 640) =>
  url.startsWith(IMAGEKIT) ? resized(`${url}/ik-thumbnail.jpg`, width) : undefined;
