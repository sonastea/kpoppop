import { Prisma, Role } from '@prisma/client';

/** What a session knows, which is how somebody logged in. */
export type SessionUser = { id?: number; discordId?: string };

/** Whose session it is. */
export type Account = { id: number; role: Role };

/** The id of no user. Prisma ignores undefined, which would match everyone. */
export const NOBODY = -1;

/**
 * Finds the user of a session, or nobody when logged out. Sessions with an `id` started with a
 * password, and end when the account doesn't have one anymore, see `linkUserToDiscord`.
 */
export const whereSessionUser = (user?: SessionUser): Prisma.UserWhereInput => {
  if (user?.id) return { id: user.id, password: { not: null } };
  if (user?.discordId) return { discord: { discordId: user.discordId } };
  return { id: NOBODY };
};
