import { disableTypes, imageSize, types } from 'image-size';

/** Anything larger doesn't fit in the database, or isn't really that large. */
const MAX_SIZE = 100_000;

// Whatever somebody uploads ends up in here, so it's best to only read what can be posted
disableTypes(types.filter((type) => !['jpg', 'png', 'gif'].includes(type)));

/**
 * How large an image shows, so that the site can leave space for it before it has downloaded. Empty
 * when it can't tell, browsers sometimes still can.
 */
export const measureImage = (image: Uint8Array): { width?: number; height?: number } => {
  try {
    const { width, height, orientation = 1 } = imageSize(image);
    if (![width, height].every((size) => size > 0 && size <= MAX_SIZE)) return {};
    // Photos of phones are often stored on their side, and say so
    return orientation >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return {};
  }
};
