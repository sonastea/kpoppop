import { Area } from 'react-easy-crop';

/** Sharp enough everywhere that it's shown, and never too big for the API. */
const MAX_SIZE = 512;

/** Resolves to a jpeg with only the cropped part of the image, named like the original. */
export const cropImage = async (src: string, crop: Area, { name }: File) => {
  const image = new Image();
  image.src = src;
  await image.decode();

  const canvas = document.createElement('canvas');
  const scale = Math.min(1, MAX_SIZE / Math.max(crop.width, crop.height));
  canvas.width = Math.round(crop.width * scale);
  canvas.height = Math.round(crop.height * scale);
  canvas
    .getContext('2d')
    ?.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
  if (!blob) throw new Error('Unable to crop the image');
  return new File([blob], name, { type: blob.type });
};
