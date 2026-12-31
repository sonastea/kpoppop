import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';

const toHttpException = (code: string): HttpException | undefined => {
  switch (code) {
    // What to update or delete isn't there, or what to connect it to
    case 'P2025':
    case 'P2003':
      return new NotFoundException('Not found.');
    case 'P2002':
      return new ConflictException('Already exists.');
  }
};

/**
 * Responds to requests for what isn't there, or already is. Nothing is wrong with the server then,
 * so it isn't logged. Any other error of the database still is.
 */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(error: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    super.catch(toHttpException(error.code) ?? error, host);
  }
}
