import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { memoryStorage } from 'multer';

/** Keeps nothing of what is too big, because all of it has to fit in memory. */
export const uploadOptions: MulterOptions = {
  storage: memoryStorage(),
  limits: { fileSize: 2_000_000, files: 2, fields: 10, fieldSize: 10_000 },
};
