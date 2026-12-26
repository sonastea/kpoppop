import type { SqlMiddleware } from '@prisma/orm-postgres/family-runtime';

const isText = (value: unknown) => typeof value === 'string';
const isInteger = (value: unknown) => Number.isInteger(value);

const CHECKS: Record<string, (value: unknown) => boolean> = {
  'pg/bool@1': (value) => typeof value === 'boolean',
  'pg/enum@1': isText,
  'pg/int4@1': isInteger,
  'pg/int8@1': (value) => typeof value === 'bigint' || isInteger(value),
  'pg/text@1': isText,
  'pg/timestamptz-date@1': (value) => value instanceof Date,
  'pg/uuid@1': isText,
  'sql/varchar@1': isText,
};

/**
 * Refuses values of another type than the column. Prisma 7 did that by itself, but since 8 the body
 * of a request could contain an object as the username, and that would be saved as JSON.
 */
export const checkTypes: SqlMiddleware = {
  name: 'check-types',
  familyId: 'sql',
  async beforeEncode(_plan, _context, params) {
    for (const { value, codecId } of params.entries()) {
      if (value === null || value === undefined || !codecId) continue;
      if (CHECKS[codecId]?.(value) === false)
        throw new TypeError(`Expected ${codecId} instead of ${typeof value}.`);
    }
  },
};
