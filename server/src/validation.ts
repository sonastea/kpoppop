import Joi from 'joi';

/** The highest one that fits in the database. */
export const MAX_ID = 2 ** 31 - 1;

export const id = Joi.number().integer().min(1).max(MAX_ID);

/** Postgres can't store a null character, and responds with an error to looking for one. */
export const text = Joi.string().pattern(/\0/, { invert: true, name: 'null characters' });

/** For what is unique. Longer ones don't always fit in an index. */
export const name = text.max(255);

/** Counts like Postgres does, where an emoji is one character. */
export const shortText = (limit: number) =>
  text.custom((value: string, helpers) =>
    value.length > limit && [...value].length > limit
      ? helpers.error('string.max', { limit })
      : value
  );

/** The body of a request. Leaves out what isn't in here, which could be any field of a record. */
export const body = (fields: Joi.PartialSchemaMap) =>
  Joi.object(fields).options({ stripUnknown: true }).required();
