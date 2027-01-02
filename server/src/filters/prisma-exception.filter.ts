import {
  ArgumentsHost,
  Catch,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { SqlQueryError } from '@prisma/orm-family-sql/errors';
import { FOREIGN_KEY_VIOLATION, UNIQUE_VIOLATION } from '../errors';

const toHttpException = (sqlState?: string): HttpException | undefined => {
  switch (sqlState) {
    // What to connect it to isn't there
    case FOREIGN_KEY_VIOLATION:
      return new NotFoundException('Not found.');
    case UNIQUE_VIOLATION:
      return new ConflictException('Already exists.');
  }
};

/**
 * Responds to requests for what isn't there, or already is. Nothing is wrong with the server then,
 * so it isn't logged. Any other error of the database still is.
 */
@Catch(SqlQueryError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(error: SqlQueryError, host: ArgumentsHost) {
    super.catch(toHttpException(error.sqlState) ?? error, host);
  }
}
