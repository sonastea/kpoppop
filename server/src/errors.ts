import { Prisma } from '@prisma/client';

/** Anything can be thrown, also what isn't an `Error`. */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Whether it's one of these errors of Prisma: https://pris.ly/d/error-reference */
export const isPrismaError = (error: unknown, ...codes: string[]): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && codes.includes(error.code);
