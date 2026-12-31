import { UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';

// Not the extension of the uploaded file. That could be .html, which would open as a page of ours.
// SVGs can have scripts too.
const EXTENSIONS = new Map([
  ['image/jpeg', '.jpg'],
  ['image/jpg', '.jpg'],
  ['image/png', '.png'],
  ['image/gif', '.gif'],
  ['image/webp', '.webp'],
  ['image/avif', '.avif'],
  ['image/bmp', '.bmp'],
  ['image/heic', '.heic'],
  ['image/heif', '.heif'],
  ['image/tiff', '.tiff'],
]);

/** Resolves to its name once it's there, because it's requested right after. */
export const storeImage = async ({ mimetype, buffer }: Express.Multer.File): Promise<string> => {
  const extension = EXTENSIONS.get(mimetype);
  if (!extension) {
    throw new UnprocessableEntityException(`Files with type ${mimetype} are not allowed.`);
  }

  const fileName = randomUUID() + extension;
  await getStorage()
    .bucket()
    .file(fileName)
    .save(buffer, { metadata: { metadata: { contentType: mimetype } } });
  return fileName;
};
