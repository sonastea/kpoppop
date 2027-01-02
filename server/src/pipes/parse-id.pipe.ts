import {
  BadRequestException,
  Injectable,
  Optional,
  ParseIntPipe,
  PipeTransform,
} from '@nestjs/common';
import { MAX_ID } from 'src/validation';

/**
 * Like `ParseIntPipe`, but only for numbers that can be an ID. Postgres fails for others, which
 * would be logged as an error of the server, and respond with a 500.
 */
@Injectable()
export class ParseIdPipe implements PipeTransform {
  private readonly parseInt = new ParseIntPipe();
  private readonly isOptional: boolean;

  constructor(@Optional() { optional = false }: { optional?: boolean } = {}) {
    this.isOptional = optional;
  }

  async transform(value: string): Promise<number | undefined> {
    if (this.isOptional && value === undefined) return undefined;
    const id = (await this.parseInt.transform(value, { type: 'custom' })) as number;
    if (id < 1 || id > MAX_ID) throw new BadRequestException('Validation failed (ID is expected)');
    return id;
  }
}
