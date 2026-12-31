/** The highest ID the database can have. The API rejects the ones that it can't. */
const MAX_ID = 2 ** 31 - 1;
/** Whether a post could have this ID. */
export const isValidId = (id: number) => id > 0 && id <= MAX_ID;

/** Link to a post. The title is only there to be readable, the id is what finds the post. */
export const memePath = (id: number, title: string) =>
  `/meme/${id}/${encodeURIComponent(title.replace(/ /g, '_'))}`;

export const isVideo = (url: string) => /\.mp4$/i.test(url.split(/[?#]/)[0]);

const IMAGEKIT = 'https://ik.imagekit.io/qxhlbjhesx/';
/** The API refuses anything larger. */
export const MAX_UPLOAD_SIZE = 2_000_000;

/** Rounded up, so that it's never as big as what is allowed. */
export const tooBigGif = ({ size }: File) =>
  `That GIF is ${(Math.ceil(size / 1e5) / 10).toFixed(1)} MB. It can be at most 2 MB.`;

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

type Sized = { url: string; width?: number | null; height?: number | null };

const ratios = new Map<string, number>();
const measuring = new Map<string, Promise<number | undefined>>();

/** For posts that know how large their picture is, which older ones don't. Saves measuring it. */
export const rememberRatio = ({ url, width, height }: Sized) => {
  if (width && height) ratios.set(url, width / height);
};

/** What `mediaRatio` found out before, or what the post said. */
export const knownRatio = (url: string) => ratios.get(url);

const measure = (url: string) => {
  const preview = isVideo(url) ? videoPoster(url, PREVIEW_WIDTH) : resized(url, PREVIEW_WIDTH);
  return new Promise<number | undefined>((resolve) => {
    if (!preview) {
      resolve(undefined);
      return;
    }
    const image = new Image();
    image.onload = () => {
      const ratio = image.naturalWidth / image.naturalHeight || undefined;
      if (ratio) ratios.set(url, ratio);
      resolve(ratio);
    };
    image.onerror = () => resolve(undefined);
    image.src = preview;
  }).finally(() => measuring.delete(url));
};

/**
 * How wide an image or a video is compared to its height, so that it can have its space before it
 * has downloaded. Undefined when finding out takes longer than `patience`.
 */
export const mediaRatio = (url: string, patience = 250) => {
  if (ratios.has(url)) return Promise.resolve(ratios.get(url));
  // Whoever ran out of patience can ask again without downloading it twice
  const measured = measuring.get(url) ?? measure(url);
  if (!measuring.has(url)) measuring.set(url, measured);
  const timeout = new Promise<undefined>((resolve) => setTimeout(resolve, patience, undefined));
  return Promise.race([measured, timeout]);
};

/** The first frame of a video, if it isn't hosted elsewhere. */
export const videoPoster = (url: string, width = 640) =>
  url.startsWith(IMAGEKIT) ? resized(`${url}/ik-thumbnail.jpg`, width) : undefined;
