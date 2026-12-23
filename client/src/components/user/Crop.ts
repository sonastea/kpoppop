import { Area } from 'react-easy-crop';

/** Resolves to a jpeg with only the cropped part of the image, named like the original. */
export const cropImage = async (src: string, crop: Area, { name, type }: File) => {
  const image = new Image();
  image.src = src;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  canvas
    .getContext('2d')
    ?.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
  if (!blob) throw new Error('Unable to crop the image');
  return new File([blob], name, { type });
};
