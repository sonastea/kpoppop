import imageCompression from 'browser-image-compression';
import libUrl from 'browser-image-compression/dist/browser-image-compression.js?url';
import { toast } from 'react-toastify/unstyled';

const options = {
  // Its worker gets this from jsDelivr otherwise, which the Content-Security-Policy blocks
  libURL: new URL(libUrl, window.location.origin).href,
  maxSizeMB: 2,
  useWebWorker: true,
};

export const compressImage = async (image: File): Promise<File> => {
  try {
    const compressed = await imageCompression(image, options);
    const file = new File([compressed], image.name, {
      lastModified: image.lastModified,
      type: image.type,
    });

    return file;
  } catch (error) {
    console.error(error);
    toast.error('There was a problem while compressing your image.');
    return image;
  }
};
