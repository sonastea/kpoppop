import imageCompression from 'browser-image-compression';
import libUrl from 'browser-image-compression/dist/browser-image-compression.js?url';

const options = {
  // Its worker gets this from jsDelivr otherwise, which the Content-Security-Policy blocks
  libURL: new URL(libUrl, window.location.origin).href,
  // Counted in units of 1024, while the API allows 2,000,000 bytes
  maxSizeMB: 1.9,
  useWebWorker: true,
};

/** At most as wide and high as `maxWidthOrHeight`, when there is one. */
export const compressImage = async (image: File, maxWidthOrHeight?: number): Promise<File> => {
  try {
    const compressed = await imageCompression(image, { ...options, maxWidthOrHeight });
    const file = new File([compressed], image.name, {
      lastModified: image.lastModified,
      type: image.type,
    });

    return file;
  } catch (error) {
    // The original works too, it only takes longer
    console.error(error);
    return image;
  }
};
