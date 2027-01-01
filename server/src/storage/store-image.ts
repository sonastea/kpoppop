import { Logger, ServiceUnavailableException, UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { getStorage } from 'firebase-admin/storage';
import { messageOf } from 'src/errors';

const logger = new Logger('Storage');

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
  // It has no timeout of its own that works. When it does get there later, nothing uses it.
  try {
    const file = getStorage().bucket().file(fileName);
    const saved = file.save(buffer, { metadata: { metadata: { contentType: mimetype } } });
    const late = new Promise<never>((_, reject) => {
      const signal = AbortSignal.timeout(30_000);
      signal.addEventListener('abort', () => reject(signal.reason));
    });
    await Promise.race([saved, late]);
  } catch (error) {
    logger.error(`Unable to store an image: ${messageOf(error)}`);
    throw new ServiceUnavailableException('Unable to store the image. Please try again later.');
  }
  return fileName;
};
