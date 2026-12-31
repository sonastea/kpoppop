import {
  ArgumentMetadata,
  Injectable,
  PipeTransform,
  UnprocessableEntityException,
} from '@nestjs/common';

@Injectable()
export class FileSizeExtValidator implements PipeTransform {
  private readonly ALLOWED_MIMETYPES = ['image/jpeg', 'image/png', 'image/gif'];
  transform(value: Express.Multer.File | undefined, _metadata: ArgumentMetadata) {
    if (!value) throw new UnprocessableEntityException('Choose a photo first.');
    const mimetype = value.mimetype;

    if (!this.ALLOWED_MIMETYPES.includes(mimetype)) {
      throw new UnprocessableEntityException(`Files with type ${mimetype} are not allowed.`);
    }

    return value;
  }
}
