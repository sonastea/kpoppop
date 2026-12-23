import { Area } from 'react-easy-crop';

/** Resolves to the url of a jpeg with only the cropped part of the image. */
export const getCroppedImg = async (src: string, crop: Area): Promise<string | null> => {
  const image = new Image();
  image.src = src;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = crop.width;
  canvas.height = crop.height;
  canvas
    .getContext('2d')
    ?.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);

  const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
  return file && URL.createObjectURL(file);
};
