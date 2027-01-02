import { NotFoundException } from '@nestjs/common';
import { SqlQueryError } from '@prisma/orm-family-sql/errors';

/** Anything can be thrown, also what isn't an `Error`. */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

// https://www.postgresql.org/docs/current/errcodes-appendix.html
export const UNIQUE_VIOLATION = '23505';
export const FOREIGN_KEY_VIOLATION = '23503';

/** Whether something already exists that there can only be one of. */
export const isTaken = (error: unknown): boolean =>
  error instanceof SqlQueryError && error.sqlState === UNIQUE_VIOLATION;

/** For what was updated, which is null when it isn't there. */
export const orNotFound = <T>(row: T | null): T => {
  if (row === null) throw new NotFoundException('Not found.');
  return row;
};
